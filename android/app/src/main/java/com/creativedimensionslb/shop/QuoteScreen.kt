package com.creativedimensionslb.shop

import android.net.Uri
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

private val projectTypes = listOf("Custom part / prototype", "Business / branded", "Prop / cosplay", "Gift / personal", "Other")

@Composable
internal fun QuoteScreen(modifier: Modifier, productName: String? = null) {
    val context = LocalContext.current
    var type by rememberSaveable { mutableStateOf("") }
    var details by rememberSaveable { mutableStateOf("") }
    var size by rememberSaveable { mutableStateOf("") }
    var quantity by rememberSaveable { mutableStateOf("") }
    var neededBy by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<String?>(null) }
    Column(modifier.verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(13.dp)) {
        SectionTitle("Get a Quote")
        Text("Tell us what you have in mind. We’ll show you a preview and a price before we print.", color = Muted)
        if (productName != null) Text(productName, color = Clay, fontWeight = FontWeight.SemiBold)
        Text("Project type", fontWeight = FontWeight.SemiBold)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            projectTypes.forEach { value ->
                FilterChip(type == value, { type = if (type == value) "" else value }, label = { Text(value) })
            }
        }
        OutlinedTextField(details, { details = it.take(900); error = null }, Modifier.fillMaxWidth(),
            label = { Text("Project details") }, minLines = 4, shape = Tile, isError = error != null)
        OutlinedTextField(size, { size = it.take(80) }, Modifier.fillMaxWidth(),
            label = { Text("Size (optional)") }, singleLine = true, shape = Tile)
        OutlinedTextField(quantity, { quantity = it.filter(Char::isDigit).take(6) }, Modifier.fillMaxWidth(),
            label = { Text("Quantity (optional)") }, singleLine = true, shape = Tile,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
        OutlinedTextField(neededBy, { neededBy = it.take(80) }, Modifier.fillMaxWidth(),
            label = { Text("Needed by (optional)") }, singleLine = true, shape = Tile)
        Text("You can attach photos, sketches, or model files in WhatsApp.", color = Muted)
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Button(onClick = {
            if (details.trim().length < 5) {
                error = "Add a short description so we know what to quote."
            } else {
                val draft = buildString {
                    appendLine("*New custom request*")
                    if (type.isNotBlank()) appendLine("*Type:* $type")
                    if (productName != null) appendLine("*About:* $productName")
                    appendLine()
                    appendLine("*Details:*")
                    appendLine(details.trim())
                    if (size.isNotBlank()) appendLine("*Size:* ${size.trim()}")
                    if (quantity.isNotBlank()) appendLine("*Quantity:* $quantity")
                    if (neededBy.isNotBlank()) appendLine("*Needed by:* ${neededBy.trim()}")
                }
                val link = Uri.parse("https://wa.me/96170304007").buildUpon().appendQueryParameter("text", draft).build()
                if (!openLink(context, link)) error = "Couldn’t open WhatsApp on this device."
                else error = null
            }
        }, modifier = Modifier.fillMaxWidth().heightIn(min = 49.dp), shape = Tile) { Text("Continue in WhatsApp") }
    }
}
