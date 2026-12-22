const quoteFileNames = fileNames => fileNames.map(fileName => JSON.stringify(fileName)).join(' ');

module.exports = {
    '*': fileNames => {
        const lintFiles = fileNames.filter(fileName =>
            /\/packages\/[^/]+\/src\/.+\.(?:ts|tsx)$/u.test(fileName.replaceAll('\\', '/'))
        );
        const lintCommands =
            lintFiles.length > 0
                ? [
                      `effect-tsgo --tsrs-lint oxlint --type-aware --deny-warnings --fix ${quoteFileNames(lintFiles)}`,
                      `eslint --fix ${quoteFileNames(lintFiles)}`,
                  ]
                : [];

        return [...lintCommands, `oxfmt --no-error-on-unmatched-pattern ${quoteFileNames(fileNames)}`];
    },
};
