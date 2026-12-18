/* oxlint-disable @typescript-eslint/no-unsafe-function-type */
/**
 * Collects the migration classes exported by every file of a webpack `require.context`, in filename order, for the TypeORM `migrations` option.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/nestjs-webpack-swc/readme.md#typeorm-migrations
 */
export const importTypeormWebpackMigrations = (requireContext: __WebpackModuleApi.RequireContext): Function[] =>
    requireContext
        .keys()
        .sort()
        .flatMap(filename =>
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the webpack require.context module is typed any; migration files export classes by name
            Object.values(requireContext(filename) as Record<string, Function>).filter(
                exported => typeof exported === 'function'
            )
        );
