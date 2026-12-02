@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.creativedimensionslb.shop

import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject

private const val PAGE_SIZE = 30

internal data class InboxNotification(
    val target: NotificationTarget,
    val title: String,
    val body: String,
    val createdAt: String,
    val read: Boolean,
)

private data class InboxPage(val items: List<InboxNotification>, val unread: Int, val before: String?)

internal class NotificationInbox(private val account: ShopAccount, private val userId: String?) {
    private val requests = Mutex()
    var items by mutableStateOf<List<InboxNotification>>(emptyList())
        private set
    var unread by mutableIntStateOf(0)
        private set
    var refreshing by mutableStateOf(false)
        private set
    private var before by mutableStateOf<String?>(null)
    val hasOlder: Boolean get() = before != null

    suspend fun refresh(older: Boolean = false) = requests.withLock {
        if (userId == null) return@withLock
        val cursor = if (older) before ?: return@withLock else null
        refreshing = true
        try {
            val page = fetch(cursor) ?: return@withLock
            items = if (older) (items + page.items).distinctBy { it.target.id } else page.items
            unread = page.unread
            before = page.before?.takeUnless { it == cursor }
        } finally {
            refreshing = false
        }
    }

    suspend fun markRead(id: String? = null) = requests.withLock {
        if (userId == null || id != null && id.isBlank()) return@withLock
        val body = if (id == null) JSONObject().put("all", true) else JSONObject().put("ids", JSONArray().put(id))
        if (account.notificationRequest(userId, "POST", "/read", body) == null) return@withLock
        val newlyRead = items.count { !it.read && (id == null || it.target.id == id) }
        items = items.map { if (id == null || it.target.id == id) it.copy(read = true) else it }
        unread = if (id == null) 0 else (unread - newlyRead).coerceAtLeast(0)
        if (id != null) fetch(null)?.let { unread = it.unread }
    }

    private suspend fun fetch(cursor: String?): InboxPage? {
        val query = "?limit=$PAGE_SIZE" + (cursor?.let { "&before=${Uri.encode(it)}" } ?: "")
        val body = account.notificationRequest(userId, "GET", query) ?: return null
        return runCatching {
            val json = JSONObject(body)
            val rows = json.getJSONArray("items")
            val notifications = (0 until rows.length()).mapNotNull { index ->
                val row = rows.getJSONObject(index)
                val target = NotificationTarget.fromPayload(row.getString("id"), row.getString("kind"),
                    row.optString("url").takeUnless { row.isNull("url") }) ?: return@mapNotNull null
                InboxNotification(target, row.getString("title"), row.getString("body"), row.getString("created_at"),
                    read = !row.isNull("read_at"))
            }
            val next = if (rows.length() == PAGE_SIZE) rows.getJSONObject(rows.length() - 1).getString("created_at") else null
            InboxPage(notifications, json.getInt("unread").coerceAtLeast(0), next)
        }.getOrNull()
    }
}

@Composable
internal fun NotificationsScreen(
    inbox: NotificationInbox, signedIn: Boolean, state: LazyListState, pushAvailable: Boolean,
    showPermission: Boolean, ordersEnabled: Boolean, promos: Boolean,
    onPermission: () -> Unit, onOrders: () -> Unit, onPromos: (Boolean) -> Unit, onSignIn: () -> Unit,
    onRefresh: () -> Unit, onOlder: () -> Unit, onReadAll: () -> Unit, onOpen: (NotificationTarget) -> Unit,
) {
    val chrome = LocalChrome.current
    val content: @Composable () -> Unit = {
        LazyColumn(Modifier.fillMaxSize(), state, contentPadding = PaddingValues(
            start = 16.dp, top = chrome.top + 16.dp, end = 16.dp, bottom = chrome.bottom + 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                Text("Notifications", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = Tight)
            }
            item {
                Card(Modifier.fillMaxWidth(), RoundedCornerShape(18.dp), fill = CD.Card) {
                    Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                        if (signedIn) NotificationSwitch("Order updates", "For orders placed with your account.",
                            ordersEnabled, pushAvailable) { onOrders() }
                        NotificationSwitch("Promos & sales", "Sale and event announcements on this device.",
                            promos, enabled = true, onToggle = onPromos)
                    }
                }
            }
            if (showPermission) item {
                SecondaryButton("Enable push notifications", Modifier.fillMaxWidth(), onClick = onPermission)
            }
            if (!signedIn) {
                item {
                    Text("Sign in to see order updates.", Modifier.padding(top = 12.dp), color = CD.w(.65f), fontSize = 14.sp)
                    SecondaryButton("Sign in", Modifier.padding(top = 10.dp), onClick = onSignIn)
                }
            } else {
                if (inbox.unread > 0) item {
                    Text("Mark all read", Modifier.press(onReadAll).padding(vertical = 10.dp),
                        color = CD.Clay, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
                items(inbox.items, key = { it.target.id }) { notification ->
                    val shape = RoundedCornerShape(16.dp)
                    Row(Modifier.fillMaxWidth().clip(shape).background(CD.Card)
                        .press({ onOpen(notification.target) }).padding(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (!notification.read) Box(Modifier.padding(top = 6.dp).size(8.dp).clip(CircleShape).background(CD.Clay))
                        Column(Modifier.weight(1f)) {
                            Text(notification.title, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            Text(notification.body, Modifier.padding(top = 4.dp), color = CD.w(.7f), fontSize = 14.sp, lineHeight = 19.sp)
                            Text(orderDate(notification.createdAt), Modifier.padding(top = 8.dp), color = CD.w(.5f), fontSize = 12.sp)
                        }
                    }
                }
                if (inbox.items.isEmpty() && !inbox.refreshing) item {
                    Text("No notifications yet.", Modifier.padding(top = 14.dp), color = CD.w(.6f), fontSize = 14.sp)
                }
                if (inbox.hasOlder) item {
                    SecondaryButton("Load older notifications", Modifier.fillMaxWidth(), onClick = onOlder)
                }
            }
        }
    }
    if (signedIn) PullToRefreshBox(inbox.refreshing, onRefresh, Modifier.fillMaxSize()) {
        content()
    } else content()
}

@Composable
private fun NotificationSwitch(title: String, subtitle: String, checked: Boolean, enabled: Boolean, onToggle: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().toggleable(checked, enabled = enabled, role = Role.Switch, onValueChange = onToggle)
        .padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text(subtitle, Modifier.padding(top = 2.dp), color = CD.w(.55f), fontSize = 13.sp, lineHeight = 18.sp)
        }
        Switch(checked, onCheckedChange = null, enabled = enabled)
    }
}
