import 'package:flutter_test/flutter_test.dart';
import 'package:staff_app/features/alerts/domain/app_notification.dart';
import 'package:staff_app/features/items/domain/movement.dart';
import 'package:staff_app/features/items/domain/stock_level.dart';
import 'package:staff_app/features/requests/domain/inventory_request.dart';
import 'package:staff_app/features/tasks/domain/task_item.dart';

void main() {
  test('ItemLookupResult parses item without costPrice and stock levels', () {
    final result = ItemLookupResult.fromJson({
      'id': '77777777-7777-4777-8777-777777777771',
      'sku': 'SKU-001',
      'name': 'Cordless Drill 18V',
      'barcode': '8901234567890',
      'categoryId': '44444444-4444-4444-8444-444444444441',
      'unitId': '66666666-6666-4666-8666-666666666661',
      'sellingPrice': '1250.50',
      'archived': false,
      'stock': [
        {
          'itemId': '77777777-7777-4777-8777-777777777771',
          'itemName': 'Cordless Drill 18V',
          'sku': 'SKU-001',
          'locationId': '22222222-2222-4222-8222-222222222221',
          'binId': '33333333-3333-4333-8333-333333333331',
          'binCode': 'A-01-01',
          'onHand': 25.5,
          'reserved': 2,
          'available': 23.5,
          'damaged': 0,
          'inTransit': 5,
          'reorderLevel': 10,
          'health': 'HEALTHY',
        },
      ],
    });

    expect(result.item.costPrice, isNull);
    expect(result.item.sellingPrice, '1250.50');
    expect(result.stock.first.available, 23.5);
    expect(result.stock.first.health, StockHealth.healthy);
  });

  test('TaskItem, AppNotification, InventoryRequest, and Movement parse JSON', () {
    final task = TaskItem.fromJson({
      'id': 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      'type': 'RECEIVE_TRANSFER',
      'refId': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      'title': 'Receive TRF-2026-0001',
      'locationId': '22222222-2222-4222-8222-222222222221',
      'itemCount': 3,
      'priority': 'HIGH',
      'createdAt': '2026-12-14T10:25:00.000Z',
    });
    final alert = AppNotification.fromJson({
      'id': 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
      'type': 'LOW_STOCK',
      'title': 'Low stock alert',
      'body': 'Safety Helmet is low',
      'read': false,
      'createdAt': '2026-12-14T10:30:00.000Z',
    });
    final req = InventoryRequest.fromJson({
      'id': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      'type': 'DAMAGE',
      'status': 'PENDING',
      'locationId': '22222222-2222-4222-8222-222222222221',
      'photoUrls': ['/uploads/damage-1.jpg'],
      'createdAt': '2026-12-14T10:20:00.000Z',
    });
    final move = Movement.fromJson({
      'id': '88888888-8888-4888-8888-888888888881',
      'type': 'STOCK_IN',
      'itemId': '77777777-7777-4777-8777-777777777771',
      'itemName': 'Cordless Drill 18V',
      'locationId': '22222222-2222-4222-8222-222222222221',
      'qty': 10,
      'userId': '11111111-1111-4111-8111-111111111111',
      'userName': 'Sanyam Gehlot',
      'createdAt': '2026-12-14T10:15:00.000Z',
    });

    expect(task.priority, TaskPriority.high);
    expect(alert.read, isFalse);
    expect(req.photoUrls, hasLength(1));
    expect(move.qty, 10);
  });
}
