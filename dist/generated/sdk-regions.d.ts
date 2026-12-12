export declare const SDK_REGIONS: {
    readonly production: {
        readonly defaultRegion: "primary";
        readonly regions: {
            readonly primary: {
                readonly controlApi: "https://api.onesay.com/v1";
                readonly realtime: "wss://realtime.onesay.com/v1";
                readonly jurisdiction: "HK";
            };
            readonly cell2: {
                readonly controlApi: "https://api.onesay.cloud/v1";
                readonly realtime: "wss://realtime.onesay.cloud/v1";
                readonly jurisdiction: "CN";
            };
        };
    };
};
export type SdkRegionEnvironment = keyof typeof SDK_REGIONS;
