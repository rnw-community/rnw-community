package com.rnwcommunity.screenchrome

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import androidx.annotation.RequiresApi
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import java.lang.ref.WeakReference
import java.lang.reflect.Method
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

@SuppressLint("ViewConstructor")
class ScreenChromeProgressiveBlurView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  var position = "top"
  var radius = 18f
  var plateau = 0f

  private var rootRef: WeakReference<ViewGroup>? = null
  private var hasPreDrawListener = false
  private var agslFailed = false
  private var effectDirty = true
  private var hasRecordedFrame = false

  private val ancestorPath = ArrayList<ViewGroup>(16)
  private val orderedChildren = ArrayList<View>(16)
  private val selfToRootMatrix = Matrix()
  private val rootToSelfMatrix = Matrix()
  private val bandRectInRoot = RectF()

  private var captureNode: RenderNode? = null
  private var cascadeNodes: Array<RenderNode>? = null
  private var cascadePaints: Array<Paint>? = null
  private var horizontalShader: RuntimeShader? = null
  private var verticalShader: RuntimeShader? = null

  private var captureScale = 0.5f
  private var captureScaleX = 0.5f
  private var captureScaleY = 0.5f
  private var marginPx = 0
  private var captureWidthPx = 0
  private var captureHeightPx = 0
  private var appliedRadiusPx = -1f
  private var appliedPlateau = -1f
  private var appliedPosition = ""
  private var appliedWidth = -1
  private var appliedHeight = -1

  private val preDrawListener = ViewTreeObserver.OnPreDrawListener {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && isAttachedToWindow && visibility == VISIBLE) {
      recordBackdrop()
    }
    true
  }

  init {
    setWillNotDraw(false)
  }

  fun applyProps() {
    effectDirty = true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && isAttachedToWindow) {
      updateEffectIfNeeded()
      recordBackdrop()
      invalidate()
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val root = rootView as? ViewGroup
      rootRef = if (root != null) WeakReference(root) else null
      attachPreDrawListener()
      effectDirty = true
      post {
        if (isAttachedToWindow) {
          updateEffectIfNeeded()
          recordBackdrop()
          invalidate()
        }
      }
    }
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    detachPreDrawListener()
    rootRef = null
    hasRecordedFrame = false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      releaseRenderNodes()
    }
  }

  override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
    super.onSizeChanged(width, height, oldWidth, oldHeight)
    effectDirty = true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && isAttachedToWindow) {
      updateEffectIfNeeded()
      recordBackdrop()
      invalidate()
    }
  }

  override fun onDraw(canvas: Canvas) {
    if (capturingView === this || Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !canvas.isHardwareAccelerated) {
      return
    }
    if (width <= 0 || height <= 0 || !radius.isFinite() || radius <= 0f) {
      return
    }

    if (capturingView != null) {
      if (hasRecordedFrame) {
        if (useAgsl()) {
          drawAgsl(canvas)
        } else {
          drawCascade(canvas)
        }
      } else {
        post {
          if (isAttachedToWindow && !hasRecordedFrame) {
            invalidate()
          }
        }
      }
      return
    }

    updateEffectIfNeeded()
    if (!hasRecordedFrame) {
      recordBackdrop()
    }
    if (!hasRecordedFrame) {
      return
    }

    if (useAgsl()) {
      drawAgsl(canvas)
    } else {
      drawCascade(canvas)
    }
  }

  private fun useAgsl(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !agslFailed

  private fun attachPreDrawListener() {
    if (!hasPreDrawListener) {
      viewTreeObserver.addOnPreDrawListener(preDrawListener)
      hasPreDrawListener = true
    }
  }

  private fun detachPreDrawListener() {
    if (hasPreDrawListener && viewTreeObserver.isAlive) {
      viewTreeObserver.removeOnPreDrawListener(preDrawListener)
    }
    hasPreDrawListener = false
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun releaseRenderNodes() {
    captureNode?.setRenderEffect(null)
    captureNode?.discardDisplayList()
    captureNode = null
    cascadeNodes?.forEach { node ->
      node.setRenderEffect(null)
      node.discardDisplayList()
    }
    cascadeNodes = null
    cascadePaints = null
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun updateEffectIfNeeded() {
    val safeRadius = if (radius.isFinite()) radius.coerceIn(0f, MAX_BLUR_RADIUS) else 0f
    val sigmaPx = safeRadius * resources.displayMetrics.density
    val clampedPlateau = if (plateau.isFinite()) plateau.coerceIn(0f, 1f) else 0f

    if (!effectDirty &&
      appliedWidth == width &&
      appliedHeight == height &&
      appliedRadiusPx == sigmaPx &&
      appliedPlateau == clampedPlateau &&
      appliedPosition == position
    ) {
      return
    }

    appliedWidth = width
    appliedHeight = height
    appliedRadiusPx = sigmaPx
    appliedPlateau = clampedPlateau
    appliedPosition = position
    effectDirty = false

    if (width <= 0 || height <= 0 || sigmaPx <= 0f) {
      return
    }

    marginPx = ceil(3f * sigmaPx).toInt().coerceAtMost(max(height, 1) * 2)

    if (useAgsl()) {
      captureScale = when {
        sigmaPx <= 24f -> 0.5f
        sigmaPx <= 72f -> 1f / 3f
        else -> (24f / sigmaPx).coerceIn(0.125f, 1f / 3f)
      }
      captureWidthPx = max(1, (width * captureScale).toInt())
      captureHeightPx = max(1, ((height + marginPx) * captureScale).toInt())
      captureScaleX = captureWidthPx.toFloat() / width.toFloat()
      captureScaleY = captureHeightPx.toFloat() / (height + marginPx).toFloat()
      configureAgslEffect(sigmaPx, clampedPlateau, falloffLogRatio(safeRadius))
    }

    if (!useAgsl()) {
      captureScale = 0.5f
      captureWidthPx = max(1, (width * captureScale).toInt())
      captureHeightPx = max(1, ((height + marginPx) * captureScale).toInt())
      captureScaleX = captureWidthPx.toFloat() / width.toFloat()
      captureScaleY = captureHeightPx.toFloat() / (height + marginPx).toFloat()
      configureCascadeEffects(sigmaPx, clampedPlateau, falloffLogRatio(safeRadius))
    }
  }

  @RequiresApi(Build.VERSION_CODES.TIRAMISU)
  private fun configureAgslEffect(sigmaPx: Float, clampedPlateau: Float, logRatio: Float) {
    val result = runCatching {
      val hShader = horizontalShader ?: RuntimeShader(VARIABLE_GAUSSIAN_AGSL).also { horizontalShader = it }
      val vShader = verticalShader ?: RuntimeShader(VARIABLE_GAUSSIAN_AGSL).also { verticalShader = it }

      val lowSigmaX = sigmaPx * captureScaleX
      val lowSigmaY = sigmaPx * captureScaleY
      val lowBandHeight = height * captureScaleY
      val plateauEnd = clampedPlateau * lowBandHeight
      val rampEnd = lowBandHeight
      val fadeSigma = max(0.45f, 0.5f * resources.displayMetrics.density * captureScaleY)

      hShader.setFloatUniform("size", captureWidthPx.toFloat(), captureHeightPx.toFloat())
      hShader.setFloatUniform("sigmaMax", lowSigmaX)
      hShader.setFloatUniform("plateauEnd", plateauEnd)
      hShader.setFloatUniform("rampEnd", rampEnd)
      hShader.setFloatUniform("fadeSigma", 0f)
      hShader.setFloatUniform("axis", 1f, 0f)
      hShader.setFloatUniform("logRatio", logRatio)
      hShader.setFloatUniform("rampHead", RAMP_HEAD)

      vShader.setFloatUniform("size", captureWidthPx.toFloat(), captureHeightPx.toFloat())
      vShader.setFloatUniform("sigmaMax", lowSigmaY)
      vShader.setFloatUniform("plateauEnd", plateauEnd)
      vShader.setFloatUniform("rampEnd", rampEnd)
      vShader.setFloatUniform("fadeSigma", fadeSigma)
      vShader.setFloatUniform("axis", 0f, 1f)
      vShader.setFloatUniform("logRatio", logRatio)
      vShader.setFloatUniform("rampHead", RAMP_HEAD)

      val hEffect = RenderEffect.createRuntimeShaderEffect(hShader, "content")
      val vEffect = RenderEffect.createRuntimeShaderEffect(vShader, "content")
      val chained = RenderEffect.createChainEffect(vEffect, hEffect)

      val node = captureNode ?: RenderNode("ScreenChromeProgressiveBlur").also { captureNode = it }
      node.setPosition(0, 0, captureWidthPx, captureHeightPx)
      node.setRenderEffect(chained)
    }

    if (result.isFailure) {
      agslFailed = true
      captureNode?.setRenderEffect(null)
    }
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun configureCascadeEffects(sigmaPx: Float, clampedPlateau: Float, logRatio: Float) {
    val baseNode = captureNode ?: RenderNode("ScreenChromeProgressiveBlur").also { captureNode = it }
    baseNode.setPosition(0, 0, captureWidthPx, captureHeightPx)
    baseNode.setRenderEffect(null)

    val lowSigma = sigmaPx * captureScale
    val levelCount = CASCADE_LEVELS
    val nodes = cascadeNodes?.takeIf { it.size == levelCount } ?: Array(levelCount) { index ->
      RenderNode("ScreenChromeBlurLevel$index")
    }.also { cascadeNodes = it }

    val paints = cascadePaints?.takeIf { it.size == levelCount } ?: Array(levelCount) {
      Paint(Paint.ANTI_ALIAS_FLAG).apply {
        xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
      }
    }.also { cascadePaints = it }

    val isBottom = position == "bottom"
    val fullHeight = height.toFloat()

    for (index in 0 until levelCount) {
      val levelSigma = lowSigma * 2.0.pow((index + 1 - levelCount).toDouble()).toFloat()
      val prevSigma = if (index == 0) min(lowSigma * exp(-logRatio), 0.5f * levelSigma) else lowSigma * 2.0.pow((index - levelCount).toDouble()).toFloat()
      val hwuiRadius = max(0.5f, (levelSigma - 0.5f) / HWUI_SIGMA_PER_RADIUS)
      val node = nodes[index]
      node.setPosition(0, 0, captureWidthPx, captureHeightPx)
      node.setRenderEffect(RenderEffect.createBlurEffect(hwuiRadius, hwuiRadius, Shader.TileMode.CLAMP))

      val varianceSpan = max(1e-5f, levelSigma * levelSigma - prevSigma * prevSigma)
      val stopPositions = FloatArray(CASCADE_MASK_STOPS + 1)
      val stopColors = IntArray(CASCADE_MASK_STOPS + 1)

      for (step in 0..CASCADE_MASK_STOPS) {
        val frac = step.toFloat() / CASCADE_MASK_STOPS
        val d = frac * fullHeight
        val localSigma = evaluateSigma(d, fullHeight, clampedPlateau, lowSigma, logRatio)
        val weight = ((localSigma * localSigma - prevSigma * prevSigma) / varianceSpan).coerceIn(0f, 1f)
        val alpha = (weight * 255f).roundToInt().coerceIn(0, 255)
        stopPositions[step] = frac
        stopColors[step] = Color.argb(alpha, 255, 255, 255)
      }

      val startY = if (isBottom) fullHeight else 0f
      val endY = if (isBottom) 0f else fullHeight
      paints[index].shader = LinearGradient(0f, startY, 0f, endY, stopColors, stopPositions, Shader.TileMode.CLAMP)
    }
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun recordBackdrop() {
    if (capturingView != null || width <= 0 || height <= 0 || !radius.isFinite() || radius <= 0f) {
      return
    }

    updateEffectIfNeeded()
    val root = rootRef?.get() ?: (rootView as? ViewGroup)?.also { rootRef = WeakReference(it) } ?: return
    if (!buildAncestorPath(root)) {
      return
    }

    computeSelfToRootMatrix(root)
    if (!selfToRootMatrix.invert(rootToSelfMatrix)) {
      return
    }

    val isBottom = position == "bottom"
    val topLocal = if (isBottom) -marginPx.toFloat() else 0f
    val bottomLocal = if (isBottom) height.toFloat() else (height + marginPx).toFloat()
    bandRectInRoot.set(0f, topLocal, width.toFloat(), bottomLocal)
    selfToRootMatrix.mapRect(bandRectInRoot)

    val baseNode = captureNode ?: return
    capturingView = this
    try {
      recordIntoNode(baseNode, root, isBottom)
      if (!useAgsl()) {
        val nodes = cascadeNodes ?: return
        for (node in nodes) {
          val cascadeCanvas = node.beginRecording(captureWidthPx, captureHeightPx)
          try {
            cascadeCanvas.drawRenderNode(baseNode)
          } finally {
            node.endRecording()
          }
        }
      }
      hasRecordedFrame = true
    } finally {
      capturingView = null
    }
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun recordIntoNode(node: RenderNode, root: ViewGroup, isBottom: Boolean) {
    val canvas = node.beginRecording(captureWidthPx, captureHeightPx)
    try {
      canvas.scale(captureScaleX, captureScaleY)
      if (isBottom) {
        canvas.scale(1f, -1f)
        canvas.translate(0f, -height.toFloat())
      }
      canvas.concat(rootToSelfMatrix)
      canvas.clipRect(bandRectInRoot)
      drawPrefix(canvas, root, depth = 0)
    } finally {
      node.endRecording()
    }
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun drawAgsl(canvas: Canvas) {
    val node = captureNode ?: return
    val saveCount = canvas.save()
    canvas.clipRect(0, 0, width, height)
    if (position == "bottom") {
      canvas.translate(0f, height.toFloat())
      canvas.scale(1f, -1f)
    }
    canvas.scale(1f / captureScaleX, 1f / captureScaleY)
    canvas.drawRenderNode(node)
    canvas.restoreToCount(saveCount)
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun drawCascade(canvas: Canvas) {
    val nodes = cascadeNodes ?: return
    val paints = cascadePaints ?: return
    val isBottom = position == "bottom"
    val fullWidth = width.toFloat()
    val fullHeight = height.toFloat()

    for (index in nodes.indices) {
      val layerSave = canvas.saveLayer(0f, 0f, fullWidth, fullHeight, null)
      val drawSave = canvas.save()
      canvas.clipRect(0, 0, width, height)
      if (isBottom) {
        canvas.translate(0f, fullHeight)
        canvas.scale(1f, -1f)
      }
      canvas.scale(1f / captureScaleX, 1f / captureScaleY)
      canvas.drawRenderNode(nodes[index])
      canvas.restoreToCount(drawSave)
      canvas.drawRect(0f, 0f, fullWidth, fullHeight, paints[index])
      canvas.restoreToCount(layerSave)
    }
  }

  private fun buildAncestorPath(root: ViewGroup): Boolean {
    ancestorPath.clear()
    var current: View? = this
    while (current != null && current !== root) {
      val parentView = current.parent as? ViewGroup ?: return false
      ancestorPath.add(parentView)
      current = parentView
    }
    if (current !== root) {
      return false
    }
    ancestorPath.reverse()
    return ancestorPath.isNotEmpty()
  }

  private fun computeSelfToRootMatrix(root: ViewGroup) {
    selfToRootMatrix.reset()
    var current: View = this
    while (current !== root) {
      val parentView = current.parent as? ViewGroup ?: break
      if (!current.matrix.isIdentity) {
        selfToRootMatrix.postConcat(current.matrix)
      }
      selfToRootMatrix.postTranslate(
        (current.left - parentView.scrollX).toFloat(),
        (current.top - parentView.scrollY).toFloat()
      )
      current = parentView
    }
  }

  private fun drawPrefix(canvas: Canvas, group: ViewGroup, depth: Int) {
    val groupSave = canvas.save()
    group.clipBounds?.let { canvas.clipRect(it) }
    group.background?.let { drawable ->
      if (drawable.bounds.isEmpty) {
        drawable.setBounds(0, 0, group.width, group.height)
      }
      drawable.draw(canvas)
    }

    val clipsChildren = group.clipChildren
    if (shouldClipGroupBounds(group)) {
      canvas.clipRect(0, 0, group.width, group.height)
    }
    canvas.translate(-group.scrollX.toFloat(), -group.scrollY.toFloat())

    val onPathChild: View = if (depth + 1 < ancestorPath.size) ancestorPath[depth + 1] else this
    val count = group.childCount
    val hasZOrder = hasNonZeroZ(group, count)

    if (hasZOrder) {
      orderedChildren.clear()
      for (i in 0 until count) {
        orderedChildren.add(group.getChildAt(i))
      }
      orderedChildren.sortBy { it.z }
    }

    for (i in 0 until count) {
      val child = if (hasZOrder) orderedChildren[i] else group.getChildAt(i)
      if (child == null) {
        continue
      }

      if (child === onPathChild) {
        if (child !== this && child is ViewGroup) {
          val childSave = canvas.save()
          applyChildTransform(canvas, child)
          drawPrefix(canvas, child, depth + 1)
          canvas.restoreToCount(childSave)
        }
        break
      }

      if (child.visibility != VISIBLE || child.alpha <= 0f || child === this) {
        continue
      }

      val childSave = canvas.save()
      applyChildTransform(canvas, child)
      val clipsBounds = clipsChildren || shouldClipGroupBounds(child)
      if (clipsBounds) {
        canvas.clipRect(0, 0, child.width, child.height)
      }
      child.clipBounds?.let { canvas.clipRect(it) }
      val clipsSelf = clipsBounds || child.clipBounds != null
      val shouldDraw = !clipsSelf || !canvas.quickReject(0f, 0f, child.width.toFloat(), child.height.toFloat())
      if (shouldDraw) {
        if (child.alpha < 1f) {
          val alphaInt = (child.alpha * 255f).roundToInt()
          if (clipsSelf) {
            canvas.saveLayerAlpha(0f, 0f, child.width.toFloat(), child.height.toFloat(), alphaInt)
          } else {
            canvas.saveLayerAlpha(null, alphaInt)
          }
        }
        if (child.scrollX != 0 || child.scrollY != 0) {
          canvas.translate(-child.scrollX.toFloat(), -child.scrollY.toFloat())
        }
        child.draw(canvas)
      }
      canvas.restoreToCount(childSave)
    }

    canvas.restoreToCount(groupSave)
  }

  private fun shouldClipGroupBounds(view: View): Boolean {
    if (view.clipToOutline || view is ScrollView || view is HorizontalScrollView) {
      return true
    }
    val overflow = readOverflow(view)
    return overflow == "hidden" || overflow == "scroll"
  }

  private fun readOverflow(view: View): String? {
    val viewClass = view.javaClass
    val method = if (overflowMethodCache.containsKey(viewClass)) {
      overflowMethodCache[viewClass]
    } else {
      val resolved = runCatching { viewClass.getMethod("getOverflow") }.getOrNull()
      overflowMethodCache[viewClass] = resolved
      resolved
    } ?: return null

    return runCatching { method.invoke(view) as? String }.getOrNull()
  }

  private fun hasNonZeroZ(group: ViewGroup, count: Int): Boolean {
    for (i in 0 until count) {
      if (group.getChildAt(i).z != 0f) {
        return true
      }
    }
    return false
  }

  private fun applyChildTransform(canvas: Canvas, child: View) {
    canvas.translate(child.left.toFloat(), child.top.toFloat())
    if (!child.matrix.isIdentity) {
      canvas.concat(child.matrix)
    }
  }

  private fun falloffLogRatio(radiusPt: Float): Float = ln(max(radiusPt / SIGMA_FLOOR, 1f))

  private fun evaluateSigma(distanceFromEdge: Float, bandHeight: Float, clampedPlateau: Float, maxSigma: Float, logRatio: Float): Float {
    val plateauPx = clampedPlateau * bandHeight
    val ramp = bandHeight - plateauPx
    if (ramp <= 0f) {
      return if (distanceFromEdge < bandHeight) maxSigma else 0f
    }
    if (distanceFromEdge >= bandHeight) {
      return 0f
    }
    val t = ((distanceFromEdge - plateauPx) / ramp).coerceIn(0f, 1f)
    val eased = (if (t < RAMP_HEAD) t * t / (2f * RAMP_HEAD) else t - RAMP_HEAD / 2f) / (1f - RAMP_HEAD / 2f)
    return maxSigma * exp(-logRatio * eased)
  }

  private companion object {
    var capturingView: ScreenChromeProgressiveBlurView? = null
    val overflowMethodCache = HashMap<Class<*>, Method?>(8)

    const val CASCADE_LEVELS = 5
    const val CASCADE_MASK_STOPS = 32
    const val MAX_BLUR_RADIUS = 200f
    const val HWUI_SIGMA_PER_RADIUS = 0.57735f
    const val SIGMA_FLOOR = 0.25f
    const val RAMP_HEAD = 0.25f

    const val VARIABLE_GAUSSIAN_AGSL = """
      uniform shader content;
      uniform float2 size;
      uniform float sigmaMax;
      uniform float plateauEnd;
      uniform float rampEnd;
      uniform float fadeSigma;
      uniform float2 axis;
      uniform float logRatio;
      uniform float rampHead;

      float sigmaAt(float y) {
        float ramp = max(0.001, rampEnd - plateauEnd);
        if (y >= rampEnd) {
          return 0.0;
        }
        float t = clamp((y - plateauEnd) / ramp, 0.0, 1.0);
        float eased = (t < rampHead ? t * t / (2.0 * rampHead) : t - 0.5 * rampHead) / (1.0 - 0.5 * rampHead);
        return sigmaMax * exp(-logRatio * eased);
      }

      half4 tap(float2 p) {
        return content.eval(clamp(p, float2(0.5), size - 0.5));
      }

      half4 main(float2 p) {
        float s = sigmaAt(p.y);
        half4 c = tap(p);
        if (s >= 0.3) {
          float k = -0.5 / (s * s);
          float stepSize = max(1.0, (3.0 * s) / 40.0);
          half4 acc = c;
          float wsum = 1.0;
          for (int i = 1; i <= 40; i++) {
            float o = float(i) * stepSize;
            if (o > 3.0 * s + 0.001) {
              break;
            }
            float w = exp(o * o * k);
            acc += w * (tap(p + axis * o) + tap(p - axis * o));
            wsum += 2.0 * w;
          }
          c = acc / wsum;
        }
        if (fadeSigma > 0.0) {
          float floorSigma = min(sigmaMax * exp(-logRatio), 0.5 * fadeSigma);
          c *= smoothstep(floorSigma, fadeSigma, s);
        }
        return c;
      }
    """
  }
}
