#import <Foundation/Foundation.h>
#import <PassKit/PassKit.h>

#import "RNPaymentsNetworkOutcome.h"

#ifndef RNP_EXPECTS_RECENT_NETWORKS
#error RNP_EXPECTS_RECENT_NETWORKS must be 0 or 1
#endif

static int failures = 0;

#define CHECK(condition, label) \
    do { \
        if (!(condition)) { \
            failures++; \
            fprintf(stderr, "FAIL: %s\n", label); \
        } else { \
            printf("ok: %s\n", label); \
        } \
    } while (0)

static BOOL isRejection(RNPaymentsNetworkOutcome *outcome) {
    return outcome.networks == nil && !outcome.isNotEnrolled && [outcome.rejectionCode isEqualToString:@"invalid_supported_network"];
}

static BOOL isProceeding(RNPaymentsNetworkOutcome *outcome, NSArray *expected) {
    return outcome.rejectionCode == nil && !outcome.isNotEnrolled && [outcome.networks isEqualToArray:expected];
}

__attribute__((unused)) static BOOL isNotEnrolled(RNPaymentsNetworkOutcome *outcome) {
    return outcome.networks == nil && outcome.rejectionCode == nil && outcome.isNotEnrolled;
}

static NSArray *recentNetworks(void) {
#if RNP_EXPECTS_RECENT_NETWORKS
    if (@available(iOS 18.4, *)) {
        return @[PKPaymentNetworkHimyan, PKPaymentNetworkJaywan];
    }
#endif
    return @[];
}

static void checkRecentNetwork(NSString *name, NSArray *expected) {
    NSString *label = [name substringFromIndex:@"PKPaymentNetwork".length];
    RNPaymentsNetworkOutcome *presentation = [RNPaymentsNetworkOutcome presentationOutcomeForNames:@[name]];
    RNPaymentsNetworkOutcome *enrollment = [RNPaymentsNetworkOutcome enrollmentOutcomeForNames:@[name]];
#if RNP_EXPECTS_RECENT_NETWORKS
    CHECK(isProceeding(presentation, expected), [[label stringByAppendingString:@" available: presentation keeps it"] UTF8String]);
    CHECK(isProceeding(enrollment, expected), [[label stringByAppendingString:@" available: enrollment keeps it"] UTF8String]);
    CHECK(!presentation.skippedRecentNetwork && !enrollment.skippedRecentNetwork, [[label stringByAppendingString:@" available: nothing skipped"] UTF8String]);
#else
    CHECK(isRejection(presentation), [[label stringByAppendingString:@" unavailable: presentation rejects"] UTF8String]);
    NSString *exhaustedMessage = @"No requested network is available with this build and iOS version";
    CHECK([presentation.rejectionMessage isEqualToString:exhaustedMessage], [[label stringByAppendingString:@" unavailable: presentation message"] UTF8String]);
    CHECK(isNotEnrolled(enrollment), [[label stringByAppendingString:@" unavailable: enrollment resolves false"] UTF8String]);
    CHECK(presentation.skippedRecentNetwork && enrollment.skippedRecentNetwork, [[label stringByAppendingString:@" unavailable: skip is reported"] UTF8String]);
#endif
}

static void checkMixedList(void) {
    NSArray *recent = recentNetworks();
    NSArray *requested = @[@"PKPaymentNetworkVisa", @"PKPaymentNetworkHimyan", @"PKPaymentNetworkAmex", @"PKPaymentNetworkJaywan"];
    NSArray *expected = recent.count
        ? @[PKPaymentNetworkVisa, recent[0], PKPaymentNetworkAmex, recent[1]]
        : @[PKPaymentNetworkVisa, PKPaymentNetworkAmex];
    CHECK(isProceeding([RNPaymentsNetworkOutcome presentationOutcomeForNames:requested], expected), "mixed list: presentation keeps order and drops unavailable");
    CHECK(isProceeding([RNPaymentsNetworkOutcome enrollmentOutcomeForNames:requested], expected), "mixed list: enrollment keeps order and drops unavailable");
}

static void checkMalformedInput(void) {
    NSArray *malformed = @[
        @"visa",
        @{@"network": @"PKPaymentNetworkVisa"},
        @1
    ];
    for (id names in malformed) {
        RNPaymentsNetworkOutcome *presentation = [RNPaymentsNetworkOutcome presentationOutcomeForNames:names];
        RNPaymentsNetworkOutcome *enrollment = [RNPaymentsNetworkOutcome enrollmentOutcomeForNames:names];
        CHECK(isRejection(presentation) && isRejection(enrollment), "non-array input: both callers reject");
        CHECK([presentation.rejectionMessage isEqualToString:@"Expected an array of supported networks"] && [enrollment.rejectionMessage isEqualToString:@"Expected an array of supported networks"], "non-array input: message");
    }
    NSArray *badEntries = @[
        @[@[@1], @"Invalid supportedNetwork passed '1'"],
        @[@[[NSNull null]], @"Invalid supportedNetwork passed '<null>'"],
        @[@[@"PKPaymentNetworkVisa", @{}], @"Invalid supportedNetwork passed '{\n}'"]
    ];
    for (NSArray *entry in badEntries) {
        NSArray *names = entry[0];
        NSString *message = entry[1];
        RNPaymentsNetworkOutcome *presentation = [RNPaymentsNetworkOutcome presentationOutcomeForNames:names];
        RNPaymentsNetworkOutcome *enrollment = [RNPaymentsNetworkOutcome enrollmentOutcomeForNames:names];
        CHECK(isRejection(presentation) && isRejection(enrollment), "non-string entry: both callers reject");
        CHECK([presentation.rejectionMessage isEqualToString:message] && [enrollment.rejectionMessage isEqualToString:message], "non-string entry: message");
    }
}

static void checkUnknownNames(void) {
    NSArray *unknown = @[
        @[@[@"PKPaymentNetworkNope"], @"Invalid supportedNetwork passed 'PKPaymentNetworkNope'"],
        @[@[@"PKPaymentNetworkVisa", @"PKPaymentNetworkNope"], @"Invalid supportedNetwork passed 'PKPaymentNetworkNope'"],
        @[@[@"himyan"], @"Invalid supportedNetwork passed 'himyan'"]
    ];
    for (NSArray *entry in unknown) {
        NSArray *names = entry[0];
        NSString *message = entry[1];
        RNPaymentsNetworkOutcome *presentation = [RNPaymentsNetworkOutcome presentationOutcomeForNames:names];
        RNPaymentsNetworkOutcome *enrollment = [RNPaymentsNetworkOutcome enrollmentOutcomeForNames:names];
        CHECK(isRejection(presentation) && isRejection(enrollment), "unknown name: both callers reject");
        CHECK([presentation.rejectionMessage isEqualToString:message] && [enrollment.rejectionMessage isEqualToString:message], "unknown name: message");
        CHECK(!presentation.skippedRecentNetwork, "unknown name: not reported as a skipped recent network");
    }
}

static void checkEmptyRequests(void) {
    CHECK(isProceeding([RNPaymentsNetworkOutcome presentationOutcomeForNames:nil], @[]), "nil request: presentation proceeds with no networks");
    CHECK(isProceeding([RNPaymentsNetworkOutcome enrollmentOutcomeForNames:nil], @[]), "nil request: enrollment proceeds with no networks");
    CHECK(isProceeding([RNPaymentsNetworkOutcome presentationOutcomeForNames:@[]], @[]), "empty request: presentation proceeds with no networks");
    CHECK(isProceeding([RNPaymentsNetworkOutcome enrollmentOutcomeForNames:@[]], @[]), "empty request: enrollment proceeds with no networks");
}

static void checkExhaustedRequest(void) {
    NSArray *names = @[@"PKPaymentNetworkHimyan", @"PKPaymentNetworkJaywan"];
    RNPaymentsNetworkOutcome *presentation = [RNPaymentsNetworkOutcome presentationOutcomeForNames:names];
    RNPaymentsNetworkOutcome *enrollment = [RNPaymentsNetworkOutcome enrollmentOutcomeForNames:names];
#if RNP_EXPECTS_RECENT_NETWORKS
    CHECK(isProceeding(presentation, recentNetworks()) && isProceeding(enrollment, recentNetworks()), "recent-only request: not exhausted when available");
#else
    CHECK(isRejection(presentation), "exhausted request: presentation rejects without a fallback list");
    CHECK(isNotEnrolled(enrollment), "exhausted request: enrollment is false without a fallback list");
#endif
}

int main(void) {
    @autoreleasepool {
        checkRecentNetwork(@"PKPaymentNetworkHimyan", recentNetworks().count ? @[recentNetworks()[0]] : @[]);
        checkRecentNetwork(@"PKPaymentNetworkJaywan", recentNetworks().count ? @[recentNetworks()[1]] : @[]);
        checkMixedList();
        checkMalformedInput();
        checkUnknownNames();
        checkEmptyRequests();
        checkExhaustedRequest();
    }
    if (failures) {
        fprintf(stderr, "%d check(s) failed\n", failures);
        return 1;
    }
    return 0;
}
