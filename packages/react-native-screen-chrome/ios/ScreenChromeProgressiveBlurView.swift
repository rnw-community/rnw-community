// Variable blur filter lookup adapted from @sbaiahmed1/react-native-blur VariableBlurView.swift, MIT,
// Copyright (c) 2025 Ahmed Sbai. See THIRD_PARTY_NOTICES.md.
import ExpoModulesCore
import UIKit

final class ScreenChromeProgressiveBlurView: ExpoView {
  var position = "top"
  var radius = 18.0
  var plateau = 0.0

  private let effectView = UIVisualEffectView(effect: UIBlurEffect(style: .regular))
  private let handoffMaskView = UIImageView()
  private var variableBlurFilter: NSObject?
  private weak var backdropLayer: CALayer?
  private var appliedKey: MaskCacheKey?
  private var needsApply = true
  private var foregroundObserver: NSObjectProtocol?
  private var reduceTransparencyObserver: NSObjectProtocol?

  private static let maskHeight = 256
  private static let maxCachedMasks = 16
  private static let maxBlurRadius = 200.0
  private static let iosInputRadiusScale = 0.5
  private static let handoffSigma = 1.0
  private static let sigmaFloor = 0.25
  private static let rampHead = 0.25
  private static var maskCache: [MaskCacheKey: CGImage] = [:]
  private static var maskCacheOrder: [MaskCacheKey] = []
  private static var handoffMaskCache: [MaskCacheKey: CGImage] = [:]
  private static var handoffMaskCacheOrder: [MaskCacheKey] = []

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    effectView.frame = bounds
    effectView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    handoffMaskView.frame = effectView.bounds
    handoffMaskView.contentMode = .scaleToFill
    effectView.mask = handoffMaskView
    addSubview(effectView)

    foregroundObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.willEnterForegroundNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.applyIfNeeded(force: true)
    }

    reduceTransparencyObserver = NotificationCenter.default.addObserver(
      forName: UIAccessibility.reduceTransparencyStatusDidChangeNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      self?.applyIfNeeded(force: true)
    }

    if #available(iOS 17.0, *) {
      registerForTraitChanges([UITraitDisplayScale.self, UITraitUserInterfaceStyle.self]) {
        (view: ScreenChromeProgressiveBlurView, _) in
        view.applyIfNeeded(force: true)
      }
    }
  }

  deinit {
    if let foregroundObserver {
      NotificationCenter.default.removeObserver(foregroundObserver)
    }
    if let reduceTransparencyObserver {
      NotificationCenter.default.removeObserver(reduceTransparencyObserver)
    }
  }

  func setNeedsApply() {
    needsApply = true
    setNeedsLayout()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      discoverBackdrop()
      applyIfNeeded(force: true)
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    effectView.frame = bounds
    handoffMaskView.frame = effectView.bounds
    applyIfNeeded()
  }

  @available(iOS, deprecated: 17.0)
  override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
    super.traitCollectionDidChange(previousTraitCollection)
    if #unavailable(iOS 17.0),
       traitCollection.displayScale != previousTraitCollection?.displayScale ||
       traitCollection.userInterfaceStyle != previousTraitCollection?.userInterfaceStyle {
      applyIfNeeded(force: true)
    }
  }

  func applyIfNeeded(force: Bool = false) {
    if UIAccessibility.isReduceTransparencyEnabled || !radius.isFinite || radius <= 0 || bounds.height <= 0 {
      effectView.isHidden = true
      appliedKey = nil
      needsApply = false
      return
    }

    if backdropLayer == nil {
      discoverBackdrop()
    }

    guard
      let backdropLayer,
      let filter = ensureVariableBlurFilter()
    else {
      effectView.isHidden = true
      appliedKey = nil
      needsApply = false
      return
    }

    let effectiveRadius = min(radius, Self.maxBlurRadius)
    let clampedPlateau = plateau.isFinite ? max(0.0, min(1.0, plateau)) : 0.0
    let targetKey = MaskCacheKey(
      isBottom: position == "bottom",
      plateauPermille: Int((clampedPlateau * 1000.0).rounded()),
      radiusTenths: Int((effectiveRadius * 10.0).rounded())
    )
    let filtersIntact = (backdropLayer.filters?.first as AnyObject?) === filter

    if !force && !needsApply && appliedKey == targetKey && filtersIntact {
      effectView.isHidden = false
      return
    }

    guard
      let maskImage = Self.cachedMaskImage(for: targetKey, plateau: clampedPlateau),
      let handoffImage = Self.cachedHandoffMaskImage(
        for: targetKey,
        plateau: clampedPlateau
      )
    else {
      effectView.isHidden = true
      appliedKey = nil
      needsApply = false
      return
    }

    effectView.isHidden = false
    handoffMaskView.image = UIImage(cgImage: handoffImage)
    handoffMaskView.frame = effectView.bounds
    effectView.mask = handoffMaskView
    hideOverlaySubviews(keeping: backdropLayer)

    filter.setValue(effectiveRadius * Self.iosInputRadiusScale, forKey: "inputRadius")
    filter.setValue(maskImage, forKey: "inputMaskImage")
    filter.setValue(true, forKey: "inputNormalizeEdges")
    backdropLayer.filters = [filter]

    if (backdropLayer.filters?.first as AnyObject?) !== filter {
      effectView.isHidden = true
      appliedKey = nil
      needsApply = false
      return
    }

    let displayScale = window?.traitCollection.displayScale ?? traitCollection.displayScale
    if displayScale > 0, backdropLayer.value(forKey: "scale") as? CGFloat != displayScale {
      backdropLayer.setValue(displayScale, forKey: "scale")
    }

    appliedKey = targetKey
    needsApply = false
  }

  private func discoverBackdrop() {
    let backdropSubview = effectView.subviews.first { subview in
      NSStringFromClass(type(of: subview.layer)).contains("Backdrop")
    } ?? effectView.subviews.first

    backdropLayer = backdropSubview?.layer
    if let backdropLayer {
      hideOverlaySubviews(keeping: backdropLayer)
    }
  }

  private func hideOverlaySubviews(keeping backdropLayer: CALayer) {
    for subview in effectView.subviews where subview.layer !== backdropLayer {
      subview.isHidden = true
      subview.alpha = 0
    }
  }

  private func ensureVariableBlurFilter() -> NSObject? {
    if let variableBlurFilter {
      return variableBlurFilter
    }

    guard
      let filterClass = NSClassFromString(String("retliFAC".reversed())) as? NSObject.Type,
      let filter = filterClass.perform(
        NSSelectorFromString(String(":epyThtiWretlif".reversed())),
        with: "variableBlur"
      )?.takeUnretainedValue() as? NSObject
    else {
      return nil
    }

    variableBlurFilter = filter
    return filter
  }

  private static func cachedMaskImage(for key: MaskCacheKey, plateau: Double) -> CGImage? {
    if let cached = maskCache[key] {
      return cached
    }

    guard let created = makeMaskImage(isBottom: key.isBottom, plateau: plateau, radius: key.radius) else {
      return nil
    }

    if maskCacheOrder.count >= maxCachedMasks, let oldest = maskCacheOrder.first {
      maskCacheOrder.removeFirst()
      maskCache.removeValue(forKey: oldest)
    }

    maskCache[key] = created
    maskCacheOrder.append(key)
    return created
  }

  private static func cachedHandoffMaskImage(
    for key: MaskCacheKey,
    plateau: Double
  ) -> CGImage? {
    if let cached = handoffMaskCache[key] {
      return cached
    }

    guard let created = makeHandoffMaskImage(isBottom: key.isBottom, plateau: plateau, radius: key.radius) else {
      return nil
    }

    if handoffMaskCacheOrder.count >= maxCachedMasks, let oldest = handoffMaskCacheOrder.first {
      handoffMaskCacheOrder.removeFirst()
      handoffMaskCache.removeValue(forKey: oldest)
    }

    handoffMaskCache[key] = created
    handoffMaskCacheOrder.append(key)
    return created
  }

  private static func evaluateWeight(distanceFromEdge: Double, plateau: Double, radius: Double) -> Double {
    let ramp = 1.0 - plateau
    if ramp <= 0.0 {
      return distanceFromEdge < 1.0 ? 1.0 : 0.0
    }
    if distanceFromEdge >= 1.0 {
      return 0.0
    }
    let t = max(0.0, min(1.0, (distanceFromEdge - plateau) / ramp))
    let progress = (t < rampHead ? t * t / (2.0 * rampHead) : t - rampHead / 2.0) / (1.0 - rampHead / 2.0)
    if radius > sigmaFloor {
      return exp(-log(radius / sigmaFloor) * progress)
    }
    return 1.0 - progress
  }

  private static func makeMaskImage(isBottom: Bool, plateau: Double, radius: Double) -> CGImage? {
    makeAlphaColumnImage { row, height in
      let distanceFromEdge = isBottom ? Double(height - 1 - row) / Double(height - 1) : Double(row) / Double(height - 1)
      return evaluateWeight(distanceFromEdge: distanceFromEdge, plateau: plateau, radius: radius)
    }
  }

  private static func makeHandoffMaskImage(isBottom: Bool, plateau: Double, radius: Double) -> CGImage? {
    let threshold = min(handoffSigma, radius * 0.5)
    return makeAlphaColumnImage { row, height in
      let distanceFromEdge = isBottom ? Double(height - 1 - row) / Double(height - 1) : Double(row) / Double(height - 1)
      let sigma = radius * evaluateWeight(distanceFromEdge: distanceFromEdge, plateau: plateau, radius: radius)
      if threshold <= 0.0 || sigma >= threshold {
        return 1.0
      }
      let floorSigma = radius > sigmaFloor ? min(sigmaFloor, 0.5 * threshold) : 0.0
      let u = max(0.0, min(1.0, (sigma - floorSigma) / (threshold - floorSigma)))
      return u * u * (3.0 - 2.0 * u)
    }
  }

  private static func makeAlphaColumnImage(alphaAt: (Int, Int) -> Double) -> CGImage? {
    let height = maskHeight
    var bytes = [UInt8](repeating: 0, count: height * 4)

    for row in 0..<height {
      let alpha = alphaAt(row, height)
      bytes[row * 4 + 3] = UInt8(max(0, min(255, Int((alpha * 255.0).rounded()))))
    }

    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)

    guard let provider = CGDataProvider(data: Data(bytes) as CFData) else {
      return nil
    }

    return CGImage(
      width: 1,
      height: height,
      bitsPerComponent: 8,
      bitsPerPixel: 32,
      bytesPerRow: 4,
      space: colorSpace,
      bitmapInfo: bitmapInfo,
      provider: provider,
      decode: nil,
      shouldInterpolate: true,
      intent: .defaultIntent
    )
  }
}

private struct MaskCacheKey: Hashable {
  let isBottom: Bool
  let plateauPermille: Int
  let radiusTenths: Int

  var radius: Double {
    Double(radiusTenths) / 10.0
  }
}
