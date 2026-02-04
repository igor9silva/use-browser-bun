import { z } from 'zod';

export interface TabState {
  url: string;
  title?: string;
  isActive: boolean;
}

export interface ElementMarker {
  index: number;
  tag: string;
  role?: string;
  type?: string;
  name?: string;
  text?: string;
  ariaLabel?: string;
  attributes?: Record<string, string>;
  dataAttributes?: Record<string, string>;
  href?: string;
  boundingBox?: { x: number; y: number; width: number; height: number };
}

export interface PageInfo {
  pagesAbove: number;
  pagesBelow: number;
  totalPages: number;
}

export interface BrowserSnapshot {
  url: string;
  title: string;
  tabs: TabState[];
  elements: ElementMarker[];
  contentPreview: string;
  pageInfo: PageInfo;
}

export type SessionId = string;

export const commandPayloadSchema = z.object({
  action: z.enum(['navigate', 'click', 'input', 'scroll', 'wait', 'snapshot', 'close']),
  sessionId: z.string(),
  params: z.record(z.any()).optional()
});

export type CommandPayload = z.infer<typeof commandPayloadSchema>;
