// Generated from canonical Delegation specs 8595001eed10f5fa56087cee0840cffbc26d186166f05a5f4a510c97c28943d6. DO NOT EDIT.
// Selection metadata only; no current authentication, permission, Consent or revocation authority.
export const DELEGATION_EXECUTION_SELECTION = {
  "rest": {
    "header": "OneSay-Delegation-Id"
  },
  "realtime": {
    "field": "delegation_id"
  }
} as const;
export function delegationExecutionAction(transport: string, operation: string): string | undefined {
  switch (transport) {
    case "rest": switch (operation) {
      case "createRoom": return "room.create";
      case "closeRoom": return "room.close";
      case "cancelTask": return "task.cancel";
      case "createAppSession": return "app.session.create";
      case "closeAppSession": return "app.session.close";
      case "revokeAppSession": return "app.session.revoke";
      case "createRTCConnection": return "rtc.connection.create";
      case "revokeRTCConnection": return "rtc.connection.revoke";
      case "createRTCPublication": return "rtc.publication.create";
      case "endRTCPublication": return "rtc.publication.end";
      case "updateRTCSubscriptions": return "rtc.subscription.update";
      case "updateRTCPacketPolicy": return "rtc.packet.policy.update";
    }
    return undefined;
    case "realtime": switch (operation) {
      case "signal.open": return "signal.open";
      case "task.cancel": return "task.cancel";
    }
    return undefined;
  }
  return undefined;
}
