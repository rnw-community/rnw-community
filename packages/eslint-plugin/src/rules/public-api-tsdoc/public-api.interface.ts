export interface PublicApiInterface {
    readonly exported: ReadonlySet<string>;
    readonly referenced: ReadonlySet<string>;
    readonly exportedNamesByFile: ReadonlyMap<string, ReadonlySet<string>>;
}
