import 'package:flutter/material.dart';

class AppTypography {
  AppTypography._();

  static const String fontFamily = '.SF Pro Text';

  static const TextStyle h1 = TextStyle(
    fontSize: 32,
    height: 38 / 32,
    fontWeight: FontWeight.w700,
  );

  static const TextStyle h2 = TextStyle(
    fontSize: 26,
    height: 34 / 26,
    fontWeight: FontWeight.w700,
  );

  static const TextStyle h3 = TextStyle(
    fontSize: 22,
    height: 30 / 22,
    fontWeight: FontWeight.w600,
  );

  static const TextStyle body = TextStyle(
    fontSize: 18,
    height: 30 / 18,
  );

  static const TextStyle codeInline = TextStyle(
    fontSize: 16,
    height: 24 / 16,
    fontFamily: 'monospace',
  );

  static const TextStyle blockquote = TextStyle(
    fontSize: 18,
    height: 30 / 18,
    fontStyle: FontStyle.italic,
  );

  static const TextStyle list = TextStyle(
    fontSize: 18,
    height: 30 / 18,
  );

  static const TextStyle label = TextStyle(
    fontSize: 14,
    height: 20 / 14,
    fontWeight: FontWeight.w500,
  );

  static const TextStyle caption = TextStyle(
    fontSize: 12,
    height: 16 / 12,
  );
}
