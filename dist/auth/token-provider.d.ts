export type TokenProvider = () => Promise<string>;
export interface BrowserAuthConfig {
    tokenProvider: TokenProvider;
    apiKey?: never;
}
export type ServerAuthConfig = {
    apiKey: string;
    tokenProvider?: never;
} | {
    apiKey?: never;
    tokenProvider: TokenProvider;
};
export declare function createBrowserAuth(config: BrowserAuthConfig): BrowserAuthConfig;
export declare function resolveBrowserToken(config: BrowserAuthConfig): Promise<string>;
export declare function resolveServerCredential(config: ServerAuthConfig): Promise<string>;
