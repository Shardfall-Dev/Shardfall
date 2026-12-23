/* JSON as it goes into the database: whole characters only (shared/protocol.js cleanJson). Every json or jsonb value that can
   hold text a player wrote is written through this. */
import P = require('../../../shared/protocol');

export const dbJson = (v: unknown): string => P.cleanJson(JSON.stringify(v));
