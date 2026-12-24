import rxjs from '@smarttools/eslint-plugin-rxjs';
import { ESLintUtils } from '@typescript-eslint/utils';
import ts from 'typescript';

/*
 * `bun lint` gives a JavaScript rule only the flags, the symbol name and the number of call signatures of a type.
 * These rules also ask for base types and union members, so the base classes of the rxjs types are listed here.
 */
const baseClasses = new Map([
    ['Subject', ['Observable']],
    ['BehaviorSubject', ['Subject']],
    ['ReplaySubject', ['Subject']],
    ['AsyncSubject', ['Subject']],
    ['AnonymousSubject', ['Subject']],
    ['WebSocketSubject', ['Subject']],
    ['Connectable', ['Observable']],
    ['ConnectableObservable', ['Observable']],
    ['GroupedObservable', ['Observable']],
    ['Subscriber', ['Subscription']],
    ['SafeSubscriber', ['Subscriber']],
]);

const namedType = name => ({
    flags: ts.TypeFlags.Object,
    objectFlags: 0,
    symbol: { name },
    getBaseTypes: () => (baseClasses.get(name) ?? []).map(namedType),
    getCallSignatures: () => [],
});

const adaptType = (type, unionMembers) => {
    const isUnion = (type.flags & ts.TypeFlags.Union) !== 0;

    return {
        flags: type.flags,
        objectFlags: 0,
        symbol: type.symbol && { name: type.symbol.name },
        types: isUnion ? unionMembers : [],
        getBaseTypes: () => (baseClasses.get(type.symbol?.name) ?? []).map(namedType),
        getCallSignatures: () => type.getCallSignatures(),
    };
};

const adaptContext = (context, unionMembers) => {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();
    const parserServices = {
        esTreeNodeToTSNodeMap: services.esTreeNodeToTSNodeMap,
        tsNodeToESTreeNodeMap: services.tsNodeToESTreeNodeMap,
        program: {
            getTypeChecker: () => ({
                getTypeAtLocation: node => {
                    const type = checker.getTypeAtLocation(node);

                    return type && adaptType(type, unionMembers);
                },
            }),
        },
    };
    const sourceCode = Object.create(context.sourceCode, { parserServices: { value: parserServices } });

    return Object.create(context, { sourceCode: { value: sourceCode } });
};

const adaptRule = (name, unionMembers = []) => {
    const rule = rxjs.rules[name];

    return [name, { ...rule, create: context => rule.create(adaptContext(context, unionMembers)) }];
};

// these rules only look at `.subscribe()` and `.pipe()` calls, where a nullable value is a nullable observable
const maybeObservable = [namedType('Observable')];

export default {
    rules: Object.fromEntries([
        adaptRule('no-async-subscribe', maybeObservable),
        adaptRule('no-create'),
        adaptRule('no-ignored-notifier'),
        adaptRule('no-implicit-any-catch', maybeObservable),
        adaptRule('no-nested-subscribe', maybeObservable),
        adaptRule('no-redundant-notify'),
        adaptRule('no-subject-unsubscribe'),
        adaptRule('no-unbound-methods'),
        adaptRule('no-unsafe-takeuntil', maybeObservable),
    ]),
};
