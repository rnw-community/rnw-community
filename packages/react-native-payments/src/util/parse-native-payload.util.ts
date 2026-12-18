// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters -- native modules emit JSON of the documented payload shape, named by the caller
export const parseNativePayload = <T>(json: string): T => JSON.parse(json) as T;
