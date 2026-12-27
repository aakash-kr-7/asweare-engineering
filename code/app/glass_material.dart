import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:liquid_glass_easy/liquid_glass_easy.dart';

import '../../foundation/tones.dart';
import '../../motion/snapshot_flip.dart';
import '../../typography/voices.dart';
import 'glass_drop.dart' show PaintedDrop;

/// How glass is drawn here (DESIGN_LANGUAGE.md). What floats is flat and lets the page through;
/// it is only glass while it is pressed or on its way (owner, 2026-12-22).
enum AsweareGlassTier {
  /// Real glass: what is under it bends, and grows under a lifted lens.
  refractive,

  /// The same shapes and the same motion, with the glass drawn in light and shade: no shader.
  translucent,

  /// Plain colour with a plain edge, for reduced motion and high contrast.
  solid,
}

/// Which glass this phone gets, and the colours that stay readable on it.
abstract final class AsweareGlass {
  /// `--dart-define=ASWEARE_GLASS=false` turns the shader off, to compare frame times.
  static const _wanted = bool.fromEnvironment(
    'ASWEARE_GLASS',
    defaultValue: true,
  );

  static final _ready = ValueNotifier(false);
  static Future<void>? _warming;

  /// Stands in for what the phone can do, so a test can build every tier.
  @visibleForTesting
  static AsweareGlassTier? debugTier;

  /// True once the shaders are compiled and this phone can run them. False until then, so the
  /// first frames, and any phone that can't, show [AsweareGlassTier.translucent].
  static ValueListenable<bool> get ready => _ready;

  /// Compiles the shaders, once per run. Skia has no live backdrop to bend, and OpenGL ES stands
  /// for the slower phones: both keep the painted tier, as does any failure.
  static Future<void> warm() => _warming ??= _warm();

  static Future<void> _warm() async {
    if (!_wanted || !ui.ImageFilter.isShaderFilterSupported) return;
    if (await SnapshotFlip.learn() || !SnapshotFlip.known) return;
    try {
      await LiquidGlassShaders.ensureLoaded();
      _ready.value = true;
    } catch (_) {
      /* The painted tier stays. */
    }
  }

  static AsweareGlassTier tierOf(BuildContext context) =>
      MediaQuery.disableAnimationsOf(context) ||
          MediaQuery.highContrastOf(context)
      ? AsweareGlassTier.solid
      : debugTier ??
            (_ready.value
                ? AsweareGlassTier.refractive
                : AsweareGlassTier.translucent);

  /// Muted words and marks standing on a floating pane: nearer to ink where the page shows through.
  static Color quiet(TC c, AsweareGlassTier tier) =>
      tier == AsweareGlassTier.solid
      ? c.inkMuted
      : Color.lerp(c.inkMuted, c.ink, .3)!;
}

/// Rebuilds its part when the glass becomes ready, or the accessibility settings change.
class AsweareGlassTierBuilder extends StatelessWidget {
  const AsweareGlassTierBuilder({super.key, required this.builder});
  final Widget Function(BuildContext context, AsweareGlassTier tier) builder;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<bool>(
    valueListenable: AsweareGlass.ready,
    builder: (context, _, _) => builder(context, AsweareGlass.tierOf(context)),
  );
}

/// What a floating piece is made of: the flat, see-through colour it is at rest, and the light and
/// the bend that come into it while it is glass. The flat fills are as clear as they can be with
/// words at 4.5:1 over a black or a white photograph (glass_test.dart measures them).
@immutable
class GlassLook {
  const GlassLook._({
    required this.flat,
    required this.solid,
    required this.edge,
    required this.on,
    this.line = const Color(0x00000000),
    this.dark = false,
    this.blur = 18,
    this.thin = .72,
    this.lit = 1,
    this.bend = 1,
  });

  /// Warm paper: the tab bar, a round button on a page.
  factory GlassLook.paper(TC c) => _paper(c, c.isDark ? .80 : .78);

  /// The same paper, thicker: a menu, whose words are smaller and not all of them ink.
  factory GlassLook.menu(TC c) => _paper(c, .92);

  static GlassLook _paper(TC c, double thick) {
    final paper = c.isDark ? const Color(0xFF232321) : const Color(0xFFFDFDFB);
    return GlassLook._(
      flat: paper.withValues(alpha: thick),
      solid: c.isDark ? c.raised : c.surface,
      edge: c.boundary,
      line: c.isDark ? const Color(0x14FFFFFF) : const Color(0x1235303D),
      on: c.ink,
      dark: c.isDark,
      lit: c.isDark ? .75 : 1.1,
    );
  }

  /// The island: smoked glass, dark in either theme and always apart from its page. On a dark page
  /// it is a shade lighter than the page and wears a fine light edge, so it never sinks into it.
  factory GlassLook.island(TC c) => GlassLook._(
    flat: c.isDark ? const Color(0xE0272725) : const Color(0xEE1C1C1A),
    solid: c.isDark ? const Color(0xFF2C2C29) : const Color(0xFF1C1C1A),
    edge: const Color(0x66FFFFFF),
    line: const Color(0x2EFFFFFF),
    on: const Color(0xFFF2F2EF),
    dark: true,
    blur: 20,
    // White paper behind smoked glass is only grey: over Light it stays ink, lit at its edge.
    thin: c.isDark ? .62 : .94,
    lit: 1.15,
    bend: 1.6,
  );

  /// Ink with the page faintly in it: a chosen control under a finger.
  factory GlassLook.ink(Color ink) => GlassLook._(
    flat: ink.withValues(alpha: .84),
    solid: ink,
    edge: const Color(0x33FFFFFF),
    on: const Color(0xFFF2F2EF),
    dark: true,
    thin: .9,
    lit: .6,
  );

  /// A button of its own colour, still that colour while it is glass.
  factory GlassLook.tint(TC c, Color fill) => GlassLook._(
    flat: fill,
    solid: fill,
    edge: c.boundary,
    on: c.ink,
    blur: 4,
    dark: c.isDark,
    thin: .7,
    lit: .9,
  );

  /// The one big action: the plus.
  factory GlassLook.accent(TC c) => GlassLook._(
    flat: c.accent,
    solid: c.accent,
    edge: c.accent,
    on: c.onAccent,
    blur: 3,
    dark: c.isDark,
    thin: .82,
    lit: 1.1,
    bend: 1.3,
  );

  /// Over a photograph or a film: dark enough for white over snow, clear enough to see the snow.
  static const photo = GlassLook._(
    flat: Color(0x960E0C0A),
    solid: Color(0xF2171512),
    edge: Color(0x66FFFFFF),
    on: Color(0xFFFFFFFF),
    blur: 14,
    dark: true,
    thin: .8,
    lit: .8,
    bend: 1.5,
  );

  /// On a dark stage with nothing behind it to show through: a shade up from the ground, with a
  /// fine edge, so a bar and the buttons beside it are plainly there.
  static const stage = GlassLook._(
    flat: Color(0xF02B2B28),
    solid: Color(0xFF2B2B28),
    edge: Color(0x66FFFFFF),
    line: Color(0x1FFFFFFF),
    on: Color(0xFFFFFFFF),
    blur: 0,
    dark: true,
    thin: .8,
    lit: .9,
  );

  /// At rest, and where nothing may move.
  final Color flat, solid, edge;

  /// Words and marks on it.
  final Color on;

  /// The one even hairline that parts a flat pane from a page of its own colour.
  final Color line;
  final bool dark;

  /// How soft the page is behind it at rest, and how much of its colour stays when it is glass.
  final double blur, thin;
  final double lit, bend;

  Color fill(AsweareGlassTier tier) =>
      tier == AsweareGlassTier.solid ? solid : flat;

  /// [live] is how much of it is glass; [shown] how much of it is there at all.
  LiquidGlassStyle style(double radius, double live, double shown) {
    final light = live * shown;
    final soft = blur * (1 - .65 * live) * shown;
    return LiquidGlassStyle(
      shape: LiquidGlassShape.roundedRectangle(
        cornerRadius: radius,
        borderWidth: 1.2,
        lightIntensity: lit * light,
        lightColor: const Color(0xFFFFFFFF).withValues(alpha: .8 * light),
        lightDirection: 70,
        borderType: OpticalBorder(
          borderSaturation: 1 + .4 * light,
          borderSolidity: (dark ? .18 : .24) * light,
          ambientIntensity: (dark ? .3 : .55) * light,
        ),
      ),
      appearance: LiquidGlassAppearance(
        color: flat.withValues(alpha: flat.a * (1 - (1 - thin) * live) * shown),
        blur: LiquidGlassBlur(sigmaX: soft, sigmaY: soft),
        saturation: 1 + .2 * light,
      ),
      refraction: LiquidGlassRefraction(
        magnification: 1 + .04 * light,
        chromaticAberration: .004 * bend * light,
        refractionType: OpticalRefraction(
          refraction: 1 + .4 * bend * light,
          refractionWidth: 14,
          depth: .16 * bend * light,
        ),
      ),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is GlassLook &&
      other.dark == dark &&
      other.flat == flat &&
      other.solid == solid &&
      other.on == on;
  @override
  int get hashCode => Object.hash(dark, flat, solid, on);
}

/// One floating piece, filling its box. At rest ([live] 0) it is a flat pane with the page soft
/// behind it; as [live] comes in it bends the page and takes the light, and goes back. It only
/// draws, and while [visible] is false it costs nothing.
class GlassPlate extends StatelessWidget {
  const GlassPlate({
    super.key,
    required this.look,
    this.radius,
    this.visible = true,
    this.shown = 1,
    this.live = 0,
    this.deform = LiquidGlassFlexDeform.none,
    this.rest = Size.zero,
  });
  final GlassLook look;

  /// Null is round-ended.
  final double? radius;
  final bool visible;

  /// 0 to 1, for a piece that comes and goes. A fade above it would put it in a picture of its
  /// own, with no page behind to show through.
  final double shown;

  /// 0 to 1: how much of it is glass just now.
  final double live;

  /// How a finger has pulled it out of [rest], its own size.
  final LiquidGlassFlexDeform deform;
  final Size rest;

  @override
  Widget build(BuildContext context) {
    if (!visible || shown <= 0) return const SizedBox.expand();
    return AsweareGlassTierBuilder(
      builder: (context, tier) => LayoutBuilder(
        builder: (context, box) {
          final own = rest.isEmpty ? box.biggest : rest;
          if (own.isEmpty) return const SizedBox.shrink();
          final corner = radius ?? own.shortestSide / 2;
          final there = shown.clamp(0.0, 1.0), glass = live.clamp(0.0, 1.0);
          if (tier == AsweareGlassTier.refractive && glass > .01) {
            return LiquidGlassLens(
              style: look.style(corner, glass, there),
              deform: deform,
              restSize: own,
              child: const SizedBox.expand(),
            );
          }
          final paint = CustomPaint(
            size: Size.infinite,
            painter: GlassPaint(look, tier, corner, there, glass),
          );
          // Opaque, or simply still: nothing shows through that would need softening.
          if (tier == AsweareGlassTier.solid || look.flat.a >= 1) return paint;
          return ClipRRect(
            borderRadius: BorderRadius.circular(corner),
            child: BackdropFilter(
              filter: ui.ImageFilter.blur(
                sigmaX: look.blur * there,
                sigmaY: look.blur * there,
              ),
              child: paint,
            ),
          );
        },
      ),
    );
  }
}

/// A flat pane as paint; [live] lights it where there is no shader to do that.
class GlassPaint extends CustomPainter {
  const GlassPaint(this.look, this.tier, this.radius, this.shown, this.live);
  final GlassLook look;
  final AsweareGlassTier tier;
  final double radius, shown, live;

  @override
  void paint(Canvas canvas, Size size) {
    final shape = RRect.fromRectAndRadius(
      Offset.zero & size,
      Radius.circular(radius),
    );
    final solid = tier == AsweareGlassTier.solid;
    final fill = look.fill(tier);
    canvas.drawRRect(
      shape,
      Paint()..color = fill.withValues(alpha: fill.a * shown),
    );
    // Without motion a press still answers: a wash of what stands on it.
    if (solid && live > 0) {
      canvas.drawRRect(
        shape,
        Paint()..color = look.on.withValues(alpha: .1 * live * shown),
      );
    }
    final line = solid ? look.edge : look.line;
    final left = line.a * shown * (solid ? 1 : 1 - live);
    if (left > 0) {
      canvas.drawRRect(
        shape.deflate(.5),
        Paint()
          ..style = PaintingStyle.stroke
          ..color = line.withValues(alpha: left),
      );
    }
    if (!solid && live > 0) {
      PaintedDrop.lightRim(canvas, shape, look.dark, live * shown);
    }
  }

  @override
  bool shouldRepaint(GlassPaint old) =>
      old.look != look ||
      old.tier != tier ||
      old.radius != radius ||
      old.shown != shown ||
      old.live != live;
}

/// The soft shadow [shapes] throw on a light page, left out under them, where it would show
/// through. It deepens as they lift off as glass ([live]). On a dark page there is none: black
/// around a bar on near-black reads as a smudged ring, so there the pane's own lighter fill and
/// fine edge set it apart (owner, 2026-12-22).
class GlassShade extends CustomPainter {
  GlassShade(
    this.shapes,
    BuildContext context, {
    this.shown = 1,
    double live = 0,
  }) : _color = context.tc.shade.withValues(
         alpha: context.tc.isDark
             ? 0
             : (.085 + .07 * live.clamp(0, 1)) * shown.clamp(0, 1),
       ),
       _offset = Offset(0, 6 + 4 * live);

  /// Empty fills the box with one round-ended shape.
  final List<RRect> shapes;
  final double shown;
  final Color _color;
  final Offset _offset;

  @override
  void paint(Canvas canvas, Size size) {
    if (_color.a == 0) return;
    var all = Path();
    for (final shape in shapes) {
      all = Path.combine(PathOperation.union, all, Path()..addRRect(shape));
    }
    final around = Path()
      ..fillType = PathFillType.evenOdd
      ..addRect((Offset.zero & size).inflate(80))
      ..addPath(all, Offset.zero);
    canvas
      ..save()
      ..clipPath(around)
      ..drawPath(
        all.shift(_offset),
        Paint()
          ..color = _color
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
      )
      ..restore();
  }

  @override
  bool shouldRepaint(GlassShade old) =>
      old._color != _color ||
      old._offset != _offset ||
      !listEquals(old.shapes, shapes);
}
