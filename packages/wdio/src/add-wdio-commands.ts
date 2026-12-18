import {
    clearInputCommand,
    openDeepLinkCommand,
    relativeClickCommand,
    slowInputCommand,
    testID$,
    testID$$,
} from './command';
import { swipeCommand } from './command/swipe.command';

import type { Browser } from 'webdriverio';

/**
 * Registers the package's custom browser and element commands, such as `testID$`, `openDeepLink`, and `slowInput`, on a WebdriverIO browser.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/wdio/readme.md#add-wdioconfigjs-to-your-e2e-project
 */
export const addWdioCommands = (context: Browser): void => {
    context.addCommand('testID$', testID$, { attachToElement: false });
    context.addCommand('testID$$', testID$$, { attachToElement: false });
    context.addCommand('openDeepLink', openDeepLinkCommand, { attachToElement: false });

    context.addCommand(
        'testID$',
        function TestID$(this: WebdriverIO.Element, testID: string) {
            return testID$(testID, this);
        },
        { attachToElement: true }
    );
    context.addCommand(
        'testID$$',
        function TestID$$(this: WebdriverIO.Element, testID: string) {
            return testID$$(testID, this);
        },
        { attachToElement: true }
    );
    context.addCommand('slowInput', slowInputCommand, { attachToElement: true });
    context.addCommand('clearInput', clearInputCommand, { attachToElement: true });
    context.addCommand('relativeClick', relativeClickCommand, { attachToElement: true });
    context.addCommand('swipe', swipeCommand, { attachToElement: true });
};
