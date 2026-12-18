#import "RNPaymentsNetworkOutcome.h"

static NSString *const RNPaymentsExhaustedNetworksMessage = @"No requested network is available with this build and iOS version";

@interface RNPaymentsNetworkOutcome ()

@property (nonatomic, readwrite, copy, nullable) NSArray<PKPaymentNetwork> *networks;
@property (nonatomic, readwrite, copy, nullable) NSString *rejectionCode;
@property (nonatomic, readwrite, copy, nullable) NSString *rejectionMessage;
@property (nonatomic, readwrite) BOOL isNotEnrolled;
@property (nonatomic, readwrite) BOOL skippedRecentNetwork;

@end

@implementation RNPaymentsNetworkOutcome

+ (instancetype)presentationOutcomeForNames:(id)names {
    RNPaymentsNetworkOutcome *outcome = [self new];
    NSString *networkError = nil;
    BOOL skippedRecentNetwork = NO;
    NSArray<PKPaymentNetwork> *networks = [self networksFromNames:names skippedRecentNetwork:&skippedRecentNetwork errorMessage:&networkError];
    outcome.skippedRecentNetwork = skippedRecentNetwork;
    if ([self isExhaustedRequest:names networks:networks]) {
        outcome.rejectionCode = @"invalid_supported_network";
        outcome.rejectionMessage = networkError ?: RNPaymentsExhaustedNetworksMessage;
        return outcome;
    }
    outcome.networks = networks;
    return outcome;
}

+ (instancetype)enrollmentOutcomeForNames:(id)names {
    RNPaymentsNetworkOutcome *outcome = [self new];
    NSString *networkError = nil;
    BOOL skippedRecentNetwork = NO;
    NSArray<PKPaymentNetwork> *networks = [self networksFromNames:names skippedRecentNetwork:&skippedRecentNetwork errorMessage:&networkError];
    outcome.skippedRecentNetwork = skippedRecentNetwork;
    if (!networks) {
        outcome.rejectionCode = @"invalid_supported_network";
        outcome.rejectionMessage = networkError;
        return outcome;
    }
    if ([self isExhaustedRequest:names networks:networks]) {
        outcome.isNotEnrolled = YES;
        return outcome;
    }
    outcome.networks = networks;
    return outcome;
}

+ (BOOL)isExhaustedRequest:(id)names networks:(NSArray<PKPaymentNetwork> *)networks {
    return !networks || (((NSArray *)names).count && !networks.count);
}

+ (NSArray<PKPaymentNetwork> *)networksFromNames:(NSArray *)names skippedRecentNetwork:(BOOL *)skippedRecentNetwork errorMessage:(NSString **)errorMessage {
    static NSString *const himyan = @"PKPaymentNetworkHimyan";
    static NSString *const jaywan = @"PKPaymentNetworkJaywan";
    static NSDictionary<NSString *, PKPaymentNetwork> *paymentNetworks;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        NSMutableDictionary<NSString *, PKPaymentNetwork> *networks = [@{
            @"PKPaymentNetworkAmex": PKPaymentNetworkAmex,
            @"PKPaymentNetworkDiscover": PKPaymentNetworkDiscover,
            @"PKPaymentNetworkMasterCard": PKPaymentNetworkMasterCard,
            @"PKPaymentNetworkVisa": PKPaymentNetworkVisa,
            @"PKPaymentNetworkChinaUnionPay": PKPaymentNetworkChinaUnionPay,
            @"PKPaymentNetworkInterac": PKPaymentNetworkInterac,
            @"PKPaymentNetworkPrivateLabel": PKPaymentNetworkPrivateLabel,
            @"PKPaymentNetworkSuica": PKPaymentNetworkSuica,
            @"PKPaymentNetworkIDCredit": PKPaymentNetworkIDCredit,
            @"PKPaymentNetworkQuicPay": PKPaymentNetworkQuicPay,
            @"PKPaymentNetworkJCB": PKPaymentNetworkJCB,
            @"PKPaymentNetworkMaestro": PKPaymentNetworkMaestro,
            @"PKPaymentNetworkEftpos": PKPaymentNetworkEftpos,
            @"PKPaymentNetworkCartesBancaires": PKPaymentNetworkCartesBancaires,
            @"PKPaymentNetworkVPay": PKPaymentNetworkVPay,
            @"PKPaymentNetworkMada": PKPaymentNetworkMada,
            @"PKPaymentNetworkElectron": PKPaymentNetworkElectron,
            @"PKPaymentNetworkElo": PKPaymentNetworkElo
        } mutableCopy];

        if (@available(iOS 14.0, *)) {
            networks[@"PKPaymentNetworkGirocard"] = PKPaymentNetworkGirocard;
            networks[@"PKPaymentNetworkBarcode"] = PKPaymentNetworkBarcode;
        }

        if (@available(iOS 14.5, *)) {
            networks[@"PKPaymentNetworkMir"] = PKPaymentNetworkMir;
        }

        if (@available(iOS 15.1, *)) {
            networks[@"PKPaymentNetworkDankort"] = PKPaymentNetworkDankort;
        }

        if (@available(iOS 16.0, *)) {
            networks[@"PKPaymentNetworkBancontact"] = PKPaymentNetworkBancontact;
        }

#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 180400
        if (@available(iOS 18.4, *)) {
            networks[himyan] = PKPaymentNetworkHimyan;
            networks[jaywan] = PKPaymentNetworkJaywan;
        }
#endif

        paymentNetworks = [networks copy];
    });

    if (names && ![names isKindOfClass:[NSArray class]]) {
        *errorMessage = @"Expected an array of supported networks";
        return nil;
    }

    NSMutableArray<PKPaymentNetwork> *result = [NSMutableArray arrayWithCapacity:names.count];
    for (id name in names) {
        PKPaymentNetwork network = [name isKindOfClass:[NSString class]] ? paymentNetworks[name] : nil;
        if (network) {
            [result addObject:network];
            continue;
        }
        if (![himyan isEqual:name] && ![jaywan isEqual:name]) {
            *errorMessage = [NSString stringWithFormat:@"Invalid supportedNetwork passed '%@'", name];
            return nil;
        }
#if __IPHONE_OS_VERSION_MAX_ALLOWED < 180400
        if (@available(iOS 18.4, *)) {
            *skippedRecentNetwork = YES;
        }
#endif
    }
    return result;
}

@end
