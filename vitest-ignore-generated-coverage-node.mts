import type { ESTree } from 'vite';
import type { CoverageV8Options } from 'vitest/node';

type IgnoreCoverageNode = NonNullable<CoverageV8Options['ignoreNode']>;

const isIdentifierNamed = (node: ESTree.Node | null | undefined, name: string): boolean =>
    node?.type === 'Identifier' && node.name === name;

const isSameReference = (left: ESTree.Node, right: ESTree.Node): boolean => {
    if (left.type === 'Identifier') {
        return isIdentifierNamed(right, left.name);
    }

    return (
        left.type === 'MemberExpression' &&
        right.type === 'MemberExpression' &&
        !left.computed &&
        !right.computed &&
        isSameReference(left.object, right.object) &&
        isSameReference(left.property, right.property)
    );
};

const isDecoratorMetadataTypeGuard = (node: ESTree.Node): boolean =>
    node.type === 'ConditionalExpression' &&
    node.test.type === 'BinaryExpression' &&
    node.test.operator === '===' &&
    node.test.left.type === 'UnaryExpression' &&
    node.test.left.operator === 'typeof' &&
    node.test.right.type === 'Literal' &&
    node.test.right.value === 'undefined' &&
    isIdentifierNamed(node.consequent, 'Object') &&
    isSameReference(node.test.left.argument, node.alternate);

export const ignoreGeneratedCoverageNode: IgnoreCoverageNode = (node, kind) =>
    kind === 'branch' && isDecoratorMetadataTypeGuard(node);
