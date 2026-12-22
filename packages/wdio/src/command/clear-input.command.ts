const attemptNativeClear = async (el: WebdriverIO.Element): Promise<void> => {
    await el.clearValue();
    await el.setValue('');
};

const forceClearWithBackspaces = async (el: WebdriverIO.Element): Promise<void> => {
    const currentValue = await el.getValue();

    // oxlint-disable-next-line typescript/no-deprecated -- performActions key sequences are not a drop-in for the element-scoped sendKeys backspace clearing
    await el.sendKeys(Array.from({ length: currentValue.length }, () => '\uE003'));
};

/**
 * Element command clearing an input natively and then deleting any remaining characters with backspaces.
 *
 * @see https://github.com/rnw-community/rnw-community/blob/master/packages/wdio/readme.md#clearinput
 */
export const clearInputCommand = async function clearInputCommand(this: WebdriverIO.Element): Promise<void> {
    await attemptNativeClear(this);
    await forceClearWithBackspaces(this);
};
