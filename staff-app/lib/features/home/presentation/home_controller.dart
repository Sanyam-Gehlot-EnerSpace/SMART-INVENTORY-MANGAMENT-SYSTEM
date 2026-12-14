import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/presentation/auth_controller.dart';
import '../data/home_repository.dart';
import '../domain/home_data.dart';

final homeRepositoryProvider = Provider<HomeRepository>((ref) {
  final dio = ref.watch(dioClientProvider).dio;
  return RemoteHomeRepository(dio);
});

final homeControllerProvider =
    AsyncNotifierProvider<HomeController, HomeData>(HomeController.new);

class HomeController extends AsyncNotifier<HomeData> {
  @override
  Future<HomeData> build() {
    ref.watch(authControllerProvider.select((s) => s.selectedLocation?.id));
    return ref.read(homeRepositoryProvider).loadHome();
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref.read(homeRepositoryProvider).loadHome(),
    );
  }
}
