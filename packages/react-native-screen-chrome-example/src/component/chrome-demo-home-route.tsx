import React from 'react';

import { ChromeDemoHomeScreen } from './chrome-demo-home-screen';

interface Props {
    readonly navigation: { navigate: (screen: string) => void };
}

export const ChromeDemoHomeRoute = ({ navigation }: Props) => {
    const navigateToScreen = (screen: string): void => void navigation.navigate(screen);

    return <ChromeDemoHomeScreen navigate={navigateToScreen} />;
};
