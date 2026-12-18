import { ignoreGeneratedCoverageNode } from './vitest-ignore-generated-coverage-node.mts';

import type { ESTree } from 'vite';
import type { CoverageV8Options } from 'vitest/node';

type IgnoreCoverageNode = NonNullable<CoverageV8Options['ignoreNode']>;

const isIdentifierNamed = (node: ESTree.Node | null | undefined, pattern: RegExp): boolean =>
    node?.type === 'Identifier' && pattern.test(node.name);

const reactCompilerCacheName = /^\$\d*$/u;
const reactCompilerCacheFactoryName = '_c';

const isCacheSlot = (node: ESTree.Node | null | undefined): boolean =>
    node?.type === 'MemberExpression' &&
    node.computed &&
    isIdentifierNamed(node.object, reactCompilerCacheName) &&
    node.property.type === 'Literal' &&
    typeof node.property.value === 'number';

const mentionsCacheSlot = (node: ESTree.Node): boolean => {
    if (isCacheSlot(node)) {
        return true;
    }

    switch (node.type) {
        case 'BinaryExpression':
            return (node.left.type !== 'PrivateIdentifier' && mentionsCacheSlot(node.left)) || mentionsCacheSlot(node.right);
        case 'UnaryExpression':
            return mentionsCacheSlot(node.argument);
        default:
            return false;
    }
};

const isCacheComparison = (node: ESTree.Node): boolean =>
    node.type === 'LogicalExpression'
        ? isCacheComparison(node.left) && isCacheComparison(node.right)
        : mentionsCacheSlot(node);

const isCacheFactoryCall = (node: ESTree.Node | null | undefined): boolean =>
    node?.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === reactCompilerCacheFactoryName;

const isCacheBookkeeping = (node: ESTree.Node): boolean => {
    if (node.type === 'ExpressionStatement') {
        const { expression } = node;

        return expression.type === 'AssignmentExpression' && (isCacheSlot(expression.left) || isCacheSlot(expression.right));
    }
    if (node.type === 'VariableDeclaration') {
        if (node.declarations.length !== 1) {
            return false;
        }

        const [declaration] = node.declarations;

        return isIdentifierNamed(declaration?.id, reactCompilerCacheName) && isCacheFactoryCall(declaration?.init);
    }

    return false;
};

export const ignoreReactCompilerCoverageNode: IgnoreCoverageNode = (node, kind) => {
    if (ignoreGeneratedCoverageNode(node, kind) === true) {
        return true;
    }
    if (kind === 'branch') {
        return (
            ((node.type === 'IfStatement' || node.type === 'ConditionalExpression') && isCacheComparison(node.test)) ||
            (node.type === 'LogicalExpression' && isCacheComparison(node))
        );
    }
    if (kind === 'statement') {
        return (node.type === 'IfStatement' && isCacheComparison(node.test)) || isCacheBookkeeping(node);
    }

    return false;
};
