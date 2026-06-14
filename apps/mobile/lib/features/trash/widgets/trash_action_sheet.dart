import 'package:flutter/material.dart';

class TrashActionButton {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback? onTap;

  const TrashActionButton({
    required this.icon,
    required this.label,
    required this.color,
    this.onTap,
  });
}
