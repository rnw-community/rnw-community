import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { CHROME_DEMO_STYLES as styles } from '../constant/chrome-demo-style';

export const KeyboardDemoMessageComposer = ({ onSend }: { readonly onSend: (message: string) => void }) => {
    const [message, setMessage] = useState('');
    const sendMessage = (): void => void onSend(message);

    return (
        <View style={styles.composer}>
            <TextInput
                onChangeText={setMessage}
                placeholder="Message"
                placeholderTextColor="rgba(255, 255, 255, 0.6)"
                style={styles.composerInput}
                testID="keyboard-demo-input"
                value={message}
            />
            <Pressable accessibilityRole="button" onPress={sendMessage} testID="keyboard-demo-send">
                <Text style={styles.footerLabel}>Send</Text>
            </Pressable>
        </View>
    );
};
