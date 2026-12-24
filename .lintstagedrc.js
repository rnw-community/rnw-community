const quoteFileNames = fileNames => fileNames.map(fileName => JSON.stringify(fileName)).join(' ');

module.exports = {
    '*': fileNames => {
        const lintFiles = fileNames.filter(fileName =>
            /\/packages\/[^/]+\/src\/.+\.(?:ts|tsx)$/u.test(fileName.replaceAll('\\', '/'))
        );
        const lintCommands =
            lintFiles.length > 0
                ? [
                      `bun lint --no-script --type-aware --deny-warnings --fix ${quoteFileNames(lintFiles)}`,
                      `bun lint --no-script -c typed-lint.config.mjs --max-warnings 0 --fix ${quoteFileNames(lintFiles)}`,
                  ]
                : [];

        return [...lintCommands, `bun fmt --no-script --no-error-on-unmatched-pattern ${quoteFileNames(fileNames)}`];
    },
};
