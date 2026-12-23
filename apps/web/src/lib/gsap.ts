'use client';

import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

if (typeof window !== 'undefined') gsap.registerPlugin(useGSAP, ScrollTrigger, DrawSVGPlugin, SplitText);

/** Scroll scenes run only for people who have not asked for less motion. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)';
export { gsap, ScrollTrigger, SplitText, useGSAP };
