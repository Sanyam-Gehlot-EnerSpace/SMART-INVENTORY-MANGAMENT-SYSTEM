import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

final _router = GoRouter(
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => const _ShellPlaceholder(),
    ),
  ],
);

void main() {
  runApp(const ProviderScope(child: StaffApp()));
}

class StaffApp extends StatelessWidget {
  const StaffApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Smart Inventory Staff',
      routerConfig: _router,
      theme: ThemeData(useMaterial3: true),
    );
  }
}

class _ShellPlaceholder extends StatelessWidget {
  const _ShellPlaceholder();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Smart Inventory Staff')),
      body: const Center(child: Text('Staff app shell ready.')),
    );
  }
}
