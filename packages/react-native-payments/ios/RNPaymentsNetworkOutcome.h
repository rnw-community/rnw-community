#import <Foundation/Foundation.h>
#import <PassKit/PassKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface RNPaymentsNetworkOutcome : NSObject

+ (instancetype)presentationOutcomeForNames:(id _Nullable)names;
+ (instancetype)enrollmentOutcomeForNames:(id _Nullable)names;

@property (nonatomic, readonly, copy, nullable) NSArray<PKPaymentNetwork> *networks;
@property (nonatomic, readonly, copy, nullable) NSString *rejectionCode;
@property (nonatomic, readonly, copy, nullable) NSString *rejectionMessage;
@property (nonatomic, readonly) BOOL isNotEnrolled;
@property (nonatomic, readonly) BOOL skippedRecentNetwork;

@end

NS_ASSUME_NONNULL_END
