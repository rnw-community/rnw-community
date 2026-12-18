interface EstreeNode {
    readonly type: string;
    readonly [key: string]: unknown;
}

type CoverageNodeKind = 'branch' | 'function' | 'statement';

const reactCompilerCacheName = /^\$\d*$/u;

const isEstreeNode = (value: unknown): value is EstreeNode =>
    typeof value === 'object' && value !== null && typeof Reflect.get(value, 'type') === 'string';

const isIdentifierNamed = (value: unknown, pattern: RegExp): boolean =>
    isEstreeNode(value) && value.type === 'Identifier' && pattern.test(String(value['name']));

const isCacheSlot = (value: unknown): boolean =>
    isEstreeNode(value) && value.type === 'MemberExpression' && isIdentifierNamed(value['object'], reactCompilerCacheName);

const mentionsCacheSlot = (value: unknown): boolean => {
    if (Array.isArray(value)) {
        return value.some(mentionsCacheSlot);
    }
    if (!isEstreeNode(value)) {
        return false;
    }

    return (
        isCacheSlot(value) ||
        Object.entries(value).some(([key, child]) => key !== 'loc' && key !== 'range' && mentionsCacheSlot(child))
    );
};

const isCacheComparison = (node: EstreeNode): boolean =>
    node.type === 'LogicalExpression' && isEstreeNode(node['left']) && isEstreeNode(node['right'])
        ? isCacheComparison(node['left']) && isCacheComparison(node['right'])
        : mentionsCacheSlot(node);

const isCacheBookkeeping = (node: EstreeNode): boolean => {
    const expression = node['expression'];
    if (node.type === 'ExpressionStatement' && isEstreeNode(expression)) {
        return (
            expression.type === 'AssignmentExpression' &&
            (isCacheSlot(expression['left']) || isCacheSlot(expression['right']))
        );
    }
    const declarations = node['declarations'];
    if (node.type === 'VariableDeclaration' && Array.isArray(declarations)) {
        const [declaration]: unknown[] = declarations;

        return (
            isEstreeNode(declaration) &&
            isIdentifierNamed(declaration['id'], reactCompilerCacheName) &&
            isEstreeNode(declaration['init']) &&
            declaration['init'].type === 'CallExpression'
        );
    }

    return false;
};

const isDecoratorMetadataTypeGuard = (node: EstreeNode): boolean => {
    const test = node['test'];

    return (
        node.type === 'ConditionalExpression' &&
        isEstreeNode(test) &&
        test.type === 'BinaryExpression' &&
        isEstreeNode(test['left']) &&
        test['left'].type === 'UnaryExpression' &&
        test['left']['operator'] === 'typeof' &&
        isEstreeNode(test['right']) &&
        test['right']['value'] === 'undefined' &&
        isIdentifierNamed(node['consequent'], /^Object$/u)
    );
};

export const ignoreGeneratedCoverageNode = (node: EstreeNode, kind: CoverageNodeKind): boolean => {
    if (kind === 'branch') {
        return (
            isDecoratorMetadataTypeGuard(node) ||
            ((node.type === 'IfStatement' || node.type === 'ConditionalExpression') && mentionsCacheSlot(node['test'])) ||
            (node.type === 'LogicalExpression' && isCacheComparison(node))
        );
    }
    if (kind === 'statement') {
        return (node.type === 'IfStatement' && mentionsCacheSlot(node['test'])) || isCacheBookkeeping(node);
    }

    return false;
};
