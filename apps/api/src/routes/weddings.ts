import { Router } from 'express';
import { schemas } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import { parse } from '../lib/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import { fireAndForget, type Notifier } from '../services/notifier';

export function weddingsRouter(notifier: Notifier): Router {
  const router = Router();

  router.post('/', requireRole('customer', 'admin'), async (req, res) => {
    const body = parse(schemas.CreateWeddingBody, req.body);
    const wedding = await req.repos.weddings.create(body);
    res.status(201).location(`/api/v1/weddings/${wedding.id}`).json({ data: wedding });
  });

  /** Couples see their own, agents see assigned + unassigned (to claim), admins see all. */
  router.get('/', requireAuth, async (req, res) => {
    res.json({ data: await req.repos.weddings.list() });
  });

  router.get('/:id', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const wedding = await req.repos.weddings.get(id);
    if (!wedding) throw new HttpError(404, 'wedding_not_found', 'Wedding not found.');
    res.json({ data: wedding });
  });

  router.patch('/:id', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const wedding = await req.repos.weddings.update(id, parse(schemas.UpdateWeddingBody, req.body));
    if (!wedding) throw new HttpError(404, 'wedding_not_found', 'Wedding not found.');
    res.json({ data: wedding });
  });

  /** Requests every vendor in a package. Busy ones become tasks for the agent. */
  router.post('/:id/package', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { packageId } = parse(schemas.RequestPackageBody, req.body);
    const result = await req.repos.weddings.requestPackage(id, packageId);
    const pending = await req.repos.bookings.awaitingVendor(id);
    if (pending.length > 0) fireAndForget(notifier.vendorActionRequired(pending));
    res.status(201).json({ data: result });
  });

  // Checklist, wedding-day timeline and messages. RLS limits all three to the people involved.
  router.get('/:id/tasks', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.weddings.tasks(id) });
  });
  router.post('/:id/tasks', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.weddings.addTask(id, parse(schemas.CreateTaskBody, req.body)) });
  });
  router.patch('/tasks/:id', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const task = await req.repos.weddings.updateTask(id, parse(schemas.UpdateTaskBody, req.body));
    if (!task) throw new HttpError(404, 'task_not_found', 'Task not found.');
    res.json({ data: task });
  });
  router.delete('/tasks/:id', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.weddings.removeTask(id))) throw new HttpError(404, 'task_not_found', 'Task not found.');
    res.status(204).end();
  });

  // People the couple wants who are not on the platform. The agent arranges them; a DB trigger
  // stops anyone else from filling in who was found.
  router.get('/:id/custom-requests', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.weddings.customRequests(id) });
  });
  router.post('/:id/custom-requests', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.weddings.addCustomRequest(id, parse(schemas.CreateCustomRequestBody, req.body)) });
  });
  router.patch('/custom-requests/:id', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const updated = await req.repos.weddings.updateCustomRequest(id, parse(schemas.UpdateCustomRequestBody, req.body));
    if (!updated) throw new HttpError(404, 'request_not_found', 'Request not found.');
    res.json({ data: updated });
  });

  router.get('/:id/timeline', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.json({ data: await req.repos.weddings.timeline(id) });
  });
  router.post('/:id/timeline', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.weddings.addTimelineItem(id, parse(schemas.CreateTimelineBody, req.body)) });
  });
  router.delete('/timeline/:id', requireRole('customer', 'agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    if (!(await req.repos.weddings.removeTimelineItem(id))) throw new HttpError(404, 'item_not_found', 'Timeline entry not found.');
    res.status(204).end();
  });

  router.get('/:id/messages', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { bookingId } = parse(schemas.MessageQuery, req.query);
    res.json({ data: await req.repos.weddings.messages(id, bookingId) });
  });
  router.post('/:id/messages', requireAuth, async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    res.status(201).json({ data: await req.repos.weddings.sendMessage(id, parse(schemas.SendMessageBody, req.body)) });
  });

  /**
   * Admin assigns an agent (or auto-assigns, if agentId is omitted); an agent may claim
   * an unassigned wedding. The couple's requested bookings go to their vendors,
   * who then have 24 hours to respond.
   */
  router.post('/:id/assign-agent', requireRole('agent', 'admin'), async (req, res) => {
    const { id } = parse(schemas.IdParams, req.params);
    const { agentId } = parse(schemas.AssignAgentBody, req.body ?? {});
    const wedding = await req.repos.weddings.assignAgent(id, agentId);
    const pending = await req.repos.bookings.awaitingVendor(id);
    if (pending.length > 0) fireAndForget(notifier.vendorActionRequired(pending));
    res.json({ data: wedding });
  });

  return router;
}
