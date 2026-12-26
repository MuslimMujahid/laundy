/** Whether a ticket number needs more room than "W-0001". */
export const hasLongNumber = (reference: string) =>
  reference.length > "W-0001".length;
