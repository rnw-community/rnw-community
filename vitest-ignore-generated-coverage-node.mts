import type { ESTree } from 'vite';
import type { CoverageV8Options } from 'vitest/node';

type IgnoreCoverageNode = NonNullable<CoverageV8Options['ignoreNode']>;

const isIdentifierNamed = (node: ESTree.Node | null | undefined, name: string): boolean =>
    node?.type === 'Identifier' && node.name === name;

const isDecoratorMetadataTypeGuard = (node: ESTree.Node): boolean =>
    node.type === 'ConditionalExpression' &&
    node.test.type === 'BinaryExpression' &&
    node.test.left.type === 'UnaryExpression' &&
    node.test.left.operator === 'typeof' &&
    node.test.right.type === 'Literal' &&
    node.test.right.value === 'undefined' &&
    isIdentifierNamed(node.consequent, 'Object');

export const ignoreGeneratedCoverageNode: IgnoreCoverageNode = (node, kind) =>
    kind === 'branch' && isDecoratorMetadataTypeGuard(node);
