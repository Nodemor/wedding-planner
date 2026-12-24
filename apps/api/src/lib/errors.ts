export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
    public readonly details?: unknown,
  ) {
    super(message ?? code);
    this.name = 'HttpError';
  }
}

/** Shape shared by PostgrestError and pg's DatabaseError. */
export interface DbErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

const FRIENDLY: Record<string, string> = {
  listing_already_booked: 'This listing is already booked on that date.',
  listing_unavailable: 'The vendor has marked this date as unavailable.',
  response_window_closed: 'The 24-hour window to respond to this booking has closed.',
  guest_count_required: 'Add your guest count first. This is priced per guest.',
  quantity_required: 'Choose a quantity first.',
  over_capacity: 'Your guest list is larger than this venue holds.',
  price_required: 'This listing has no price yet. Set one first.',
  vendor_not_verified: 'This vendor is not taking bookings right now.',
  category_not_open: 'This category is not open yet.',
  wedding_closed: 'This wedding is closed, so it cannot take new bookings.',
  wedding_date_in_past: 'This wedding date has passed.',
  wedding_date_locked_by_bookings: 'Cancel the live bookings before changing the wedding date.',
  booking_not_awaiting_response: 'This request has already been answered.',
  booking_not_cancellable: 'This booking can no longer be cancelled here. Ask your agent.',
  booking_not_swappable: 'A confirmed booking cannot be swapped.',
  booking_not_accepted: 'The vendor has to accept before a payment can be recorded.',
  booking_not_confirmed: 'Only confirmed bookings can be completed.',
  event_not_happened_yet: 'You can complete a booking on or after the event date.',
  decline_reason_required: 'Give a reason so the agent can find a backup.',
  cancellation_policy_required: 'Add a cancellation policy before verifying this vendor.',
  assign_an_agent_first: 'Assign an agent to this wedding first.',
  no_agents_available: 'There are no agents yet. Give someone the agent role first.',
  wedding_already_assigned: 'Another agent already has this wedding.',
  only_the_vendor_can_approve: 'Only the vendor can approve changes to their page.',
  portfolio_edit_already_reviewed: 'This change has already been reviewed.',
  reviews_require_completed_booking: 'You can review a vendor once the booking is completed.',
  only_the_agent_can_arrange: 'Your agent fills this part in.',
  arranged_needs_a_name: 'Say who you arranged.',
  transfer_being_checked: 'Your agent is still checking your last transfer.',
  transfer_already_checked: 'Someone has already dealt with this one.',
  nothing_to_pay: 'There is nothing left to pay on this booking.',
  already_paid: 'This amount is already recorded on the booking. Mark the transfer as not received if it is the same money.',
  order_not_found: 'Payment not found.',
  commission_not_pending: 'This commission has already been settled.',
};

const isCode = (s: string) => /^[a-z][a-z0-9_]*$/.test(s);

/**
 * Maps database errors to HTTP errors.
 *  - PTxxx      -> xxx (our SQL functions raise these; PostgREST uses the same convention)
 *  - 23505      -> 409 (unique violation, e.g. double booking)
 *  - 42501      -> 403 (row-level security rejected the write)
 *  - PGRST116   -> 404 (.single() found nothing)
 */
export function fromDbError(err: DbErrorLike): HttpError {
  const sqlState = err.code ?? '';
  const raw = err.message ?? 'database_error';
  const code = isCode(raw) ? raw : undefined;
  const message = (code && FRIENDLY[code]) ?? raw;

  const ptMatch = /^PT(\d{3})$/.exec(sqlState);
  if (ptMatch) {
    return new HttpError(Number(ptMatch[1]), code ?? 'error', message);
  }

  switch (sqlState) {
    case '23505':
      return new HttpError(409, code ?? 'conflict', code ? message : 'This record already exists.');
    case '23503':
      // A foreign key fails both ways: pointing at nothing, or deleting something still in use.
      return /still referenced|on delete|update or delete/i.test(raw)
        ? new HttpError(409, 'still_in_use', 'Something still depends on this, so it cannot be deleted.')
        : new HttpError(400, 'invalid_reference', 'A referenced record does not exist.');
    case '23502':
    case '23514':
    case '22P02':
    case '22007':
    case '22008':
      return new HttpError(400, 'invalid_input', raw);
    case '42501':
      return new HttpError(403, 'forbidden', 'You are not allowed to do that.');
    case 'PGRST116':
      return new HttpError(404, 'not_found', 'Not found.');
    case 'PGRST301':
    case 'PGRST302':
      return new HttpError(401, 'invalid_token', 'Your session is invalid or expired.');
    default:
      return new HttpError(500, 'database_error', 'Unexpected database error.', {
        sqlState,
        message: raw,
      });
  }
}
