package com.example

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class UpdateCleanupReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      UpdateStore.cleanupIfInstalledOrStale(context)
      val manager = context.getSystemService(NotificationManager::class.java)
      runCatching { manager?.cancel(UpdateDownloadService.NOTIF_ID_READY) }
    }
  }
}
