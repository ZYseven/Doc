import 'package:flutter_test/flutter_test.dart';
import 'package:doc_mobile/core/responsive/responsive_layout.dart';

void main() {
  group('ResponsiveLayout.shouldUseTabletLayout', () {
    test('840x600 → true (tablet landscape at breakpoint)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 840, height: 600),
        isTrue,
      );
    });

    test('839x600 → false (just below breakpoint)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 839, height: 600),
        isFalse,
      );
    });

    test('1000x1200 → false (portrait tablet, height > width)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 1000, height: 1200),
        isFalse,
      );
    });

    test('400x900 → false (phone portrait)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 400, height: 900),
        isFalse,
      );
    });

    test('900x800 → true (wider than tall, above breakpoint)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 900, height: 800),
        isTrue,
      );
    });

    test('840x840 → false (square, not landscape)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 840, height: 840),
        isFalse,
      );
    });

    test('1280x800 → true (common tablet landscape)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 1280, height: 800),
        isTrue,
      );
    });

    test('1024x768 → true (iPad aspect in landscape)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 1024, height: 768),
        isTrue,
      );
    });

    test('1920x1080 → true (large landscape desktop/window)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 1920, height: 1080),
        isTrue,
      );
    });

    test('600x960 → false (tablet portrait, width below breakpoint)', () {
      expect(
        ResponsiveLayout.shouldUseTabletLayout(width: 600, height: 960),
        isFalse,
      );
    });
  });
}
