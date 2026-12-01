// Generated from canonical Delegation specs b442540b23c2af9877d21bd0a993e9be041fc7970c6f92ea9703a0402a15fbd7. DO NOT EDIT.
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
                case "endRTCPublication": return "rtc.publication.end";
                case "createAgentSandboxSession": return "agent_sandbox.start";
                case "stopAgentSandboxSession": return "agent_sandbox.stop";
                case "approveAgentSandboxAction": return "agent_sandbox.action.approve";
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
