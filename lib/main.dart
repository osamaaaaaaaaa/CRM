import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app.dart';
import 'core/config.dart';
import 'data/supabase_api.dart';

/// The app starts by giving Arabic its month names, then opening the session it already has.
/// Nothing is fetched here: the first screen asks for what it needs, so a slow network shows
/// one spinner instead of a blank page.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('ar_EG');
  await Supabase.initialize(url: Config.supabaseUrl, publishableKey: Config.supabaseKey);
  runApp(RawafedApp(api: SupabaseCrmApi()));
}
