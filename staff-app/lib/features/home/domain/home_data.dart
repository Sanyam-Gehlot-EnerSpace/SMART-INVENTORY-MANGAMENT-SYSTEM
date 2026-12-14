import '../../alerts/domain/app_notification.dart';
import '../../requests/domain/inventory_request.dart';
import '../../tasks/domain/task_item.dart';

class HomeData {
  const HomeData({
    required this.tasks,
    required this.alerts,
    required this.requests,
  });

  final List<TaskItem> tasks;
  final List<AppNotification> alerts;
  final List<InventoryRequest> requests;
}
