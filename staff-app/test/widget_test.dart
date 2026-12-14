import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:staff_app/main.dart';

void main() {
  testWidgets('StaffApp shell renders', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: StaffApp()));
    await tester.pumpAndSettle();

    expect(find.text('Smart Inventory Staff'), findsOneWidget);
    expect(find.text('Staff app shell ready.'), findsOneWidget);
  });
}
