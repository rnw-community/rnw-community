const quoteFileNames = fileNames => fileNames.map(fileName => JSON.stringify(fileName)).join(' ');

module.exports = {
    '*': fileNames => {
        const lintFiles = fileNames.filter(fileName => /\/packages\/[^/]+\/.+\.(?:ts|tsx)$/u.test(fileName));
        const lintCommands =
            lintFiles.length > 0
                ? [
                      `pnpm exec oxlint --fix ${quoteFileNames(lintFiles)}`,
                      `pnpm exec eslint --fix ${quoteFileNames(lintFiles)}`,
                  ]
                : [];

        return [...lintCommands, `pnpm exec oxfmt --no-error-on-unmatched-pattern ${quoteFileNames(fileNames)}`];
    },
};
