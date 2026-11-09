export declare const DELEGATION_EXECUTION_SELECTION: {
    readonly rest: {
        readonly header: "OneSay-Delegation-Id";
    };
    readonly realtime: {
        readonly field: "delegation_id";
    };
};
export declare function delegationExecutionAction(transport: string, operation: string): string | undefined;
