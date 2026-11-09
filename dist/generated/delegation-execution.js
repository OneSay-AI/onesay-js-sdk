// Generated from canonical Delegation specs 9b51fe333df7b3136d2eb20bc0725b810663a40bf66dc62ae234d1f593d850bf. DO NOT EDIT.
// Selection metadata only; no current authentication, permission, Consent or revocation authority.
export const DELEGATION_EXECUTION_SELECTION = {
    "rest": {
        "header": "OneSay-Delegation-Id"
    },
    "realtime": {
        "field": "delegation_id"
    }
};
export function delegationExecutionAction(transport, operation) {
    switch (transport) {
        case "rest":
            switch (operation) {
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
        case "realtime":
            switch (operation) {
                case "signal.open": return "signal.open";
                case "task.cancel": return "task.cancel";
            }
            return undefined;
    }
    return undefined;
}
