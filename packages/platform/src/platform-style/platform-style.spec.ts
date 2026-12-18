import '../platform/platform.mock';
import { describe, expect, it, vi } from 'vitest';

import * as constants from '../platform/platform';

import { androidStyles, iosStyles, mobileStyles, webStyles } from './platform-style';

describe('platform styles', () => {
    const styleObj = { backgroundColor: 'red' };

    it('should return empty style if platform does not match', () => {
        expect.hasAssertions();

        vi.spyOn(constants, 'isWeb', 'get').mockReturnValue(false);

        expect(webStyles(styleObj)).not.toStrictEqual(styleObj);
    });

    it('should apply webStyles if platform is WEB', () => {
        expect.hasAssertions();

        vi.spyOn(constants, 'isWeb', 'get').mockReturnValue(true);

        expect(webStyles(styleObj)).toStrictEqual(styleObj);
    });

    it('should apply iosStyles if platform is IOS', () => {
        expect.hasAssertions();

        vi.spyOn(constants, 'isIOS', 'get').mockReturnValue(true);

        expect(iosStyles(styleObj)).toStrictEqual(styleObj);
    });

    it('should apply androidStyles if platform is Android', () => {
        expect.hasAssertions();

        vi.spyOn(constants, 'isAndroid', 'get').mockReturnValue(true);

        expect(androidStyles(styleObj)).toStrictEqual(styleObj);
    });

    it('should apply mobileStyles if platform is Android or IOS', () => {
        expect.hasAssertions();

        vi.spyOn(constants, 'isMobile', 'get').mockReturnValue(true);

        expect(mobileStyles(styleObj)).toStrictEqual(styleObj);
    });
});
