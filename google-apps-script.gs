function ensureSheetStructure(ss) {
  ss = ss || SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Active spreadsheet not found.");
  }
  var clientSheet = ss.getSheets()[0];
  var affSheet = ss.getSheetByName("Affiliates") || ss.insertSheet("Affiliates");
  var invSheet = ss.getSheetByName("Invites") || ss.insertSheet("Invites");

  var clientHeaders = [
    "Tarikh & Masa",
    "Nama",
    "Email",
    "No Telefon",
    "Status",
    "Affiliate ID",
    "Nama Affiliate",
    "Komisen",
    "Pakej",
    "Kod Daftar",
    "ID Affiliate Sendiri"
  ];
  if (clientSheet.getLastRow() === 0) {
    clientSheet.appendRow(clientHeaders);
  } else {
    for (var i = 0; i < clientHeaders.length; i++) {
      if (!clientSheet.getRange(1, i + 1).getValue()) {
        clientSheet.getRange(1, i + 1).setValue(clientHeaders[i]);
      }
    }
  }

  var affHeaders = [
    "Tarikh & Masa",
    "Affiliate ID",
    "Nama",
    "Email",
    "No Telefon",
    "Status",
    "Password Hash",
    "Upline ID"
  ];
  if (affSheet.getLastRow() === 0) {
    affSheet.appendRow(affHeaders);
  } else {
    for (var j = 0; j < affHeaders.length; j++) {
      if (!affSheet.getRange(1, j + 1).getValue()) {
        affSheet.getRange(1, j + 1).setValue(affHeaders[j]);
      }
    }
  }

  var invHeaders = [
    "Tarikh & Masa",
    "Kod Jemputan",
    "Upline ID",
    "Nama Upline",
    "Pakej",
    "Nota",
    "Status",
    "Digunakan Pada",
    "Digunakan Oleh"
  ];
  if (invSheet.getLastRow() === 0) {
    invSheet.appendRow(invHeaders);
  } else {
    for (var k = 0; k < invHeaders.length; k++) {
      if (!invSheet.getRange(1, k + 1).getValue()) {
        invSheet.getRange(1, k + 1).setValue(invHeaders[k]);
      }
    }
  }

  return {
    clientSheet: clientSheet,
    affSheet: affSheet,
    invSheet: invSheet
  };
}

// Boleh tekan "Run" pada fungsi setupSheets ini di Apps Script untuk terus cipta semua tab & lajur baharu.
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheetStructure(ss);
}

// AMARAN: Jalankan fungsi clearAllData ini SEKALI SAHAJA jika mahu padam semua data ujian lama (baris 2 ke bawah) sambil mengekalkan tajuk lajur.
function clearAllData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var list = [
    ss.getSheets()[0],
    ss.getSheetByName("Affiliates"),
    ss.getSheetByName("Invites")
  ];
  for (var i = 0; i < list.length; i++) {
    var sh = list[i];
    if (!sh) continue;
    var lastRow = sh.getLastRow();
    if (lastRow > 1) {
      sh.deleteRows(2, lastRow - 1);
    }
  }
}

function doGet(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("SECRET");
  if (expectedSecret && (!e.parameter || e.parameter.secret !== expectedSecret)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ensureSheetStructure(ss);

  return ContentService.createTextOutput(
    JSON.stringify({
      version: 5,
      supportsStatusUpdate: true,
      supportsAffiliates: true,
      supportsCommission: true,
      supportsInvites: true,
      rows: sheets.clientSheet.getDataRange().getDisplayValues(),
      affiliateRows: sheets.affSheet.getDataRange().getDisplayValues(),
      inviteRows: sheets.invSheet.getDataRange().getDisplayValues()
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents || "{}");
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("SECRET");
  if (expectedSecret && body.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ensureSheetStructure(ss);
  var clientSheet = sheets.clientSheet;
  var affSheet = sheets.affSheet;
  var invSheet = sheets.invSheet;

  if (body.action === "updateStatus") {
    var rowNumber = Number(body.rowNumber);
    var status = String(body.status || "").trim();
    if (!rowNumber || rowNumber < 2 || !status) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid row or status" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    clientSheet.getRange(rowNumber, 5).setValue(status);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updated: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "updateCommission") {
    var commRow = Number(body.rowNumber);
    var commStatus = String(body.commissionStatus || "").trim();
    if (!commRow || commRow < 2 || !commStatus) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid row or commission status" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    clientSheet.getRange(commRow, 8).setValue(commStatus);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedCommission: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "addAffiliate") {
    affSheet.appendRow([
      body.timestamp || "",
      body.affiliateId || "",
      body.name || "",
      body.email || "",
      body.phone || "",
      body.status || "Active",
      body.passwordHash || "",
      body.uplineId || "DIRECT"
    ]);
    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        addedAffiliate: true,
        rowNumber: affSheet.getLastRow()
      })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "updateAffiliateStatus") {
    var affRow = Number(body.rowNumber);
    var affStatus = String(body.status || "").trim();
    if (!affRow || affRow < 2 || !affStatus) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid affiliate row" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    affSheet.getRange(affRow, 6).setValue(affStatus);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedAffiliate: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "updateAffiliatePassword") {
    var pwdRow = Number(body.rowNumber);
    var pwdHash = String(body.passwordHash || "").trim();
    if (!pwdRow || pwdRow < 2 || !pwdHash) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid affiliate password update" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    affSheet.getRange(pwdRow, 7).setValue(pwdHash);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedAffiliatePassword: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "createInvite") {
    invSheet.appendRow([
      body.timestamp || "",
      body.code || "",
      body.uplineId || "DIRECT",
      body.uplineName || "Direct HQ",
      body.packageName || "",
      body.note || "",
      body.status || "Unused",
      "",
      ""
    ]);
    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        createdInvite: true,
        rowNumber: invSheet.getLastRow()
      })
    ).setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "updateInvite") {
    var invRow = Number(body.rowNumber);
    var invStatus = String(body.status || "").trim();
    if (!invRow || invRow < 2 || !invStatus) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid invite row" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    invSheet.getRange(invRow, 7).setValue(invStatus);
    if (body.usedAt !== undefined) {
      invSheet.getRange(invRow, 8).setValue(body.usedAt);
    }
    if (body.usedBy !== undefined) {
      invSheet.getRange(invRow, 9).setValue(body.usedBy);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedInvite: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  clientSheet.appendRow([
    body.timestamp || "",
    body.name || "",
    body.email || "",
    body.phone || "",
    body.status || "Verified",
    body.affiliateId || "DIRECT",
    body.affiliateName || "-",
    body.commissionStatus || "Unpaid",
    body.packageName || "-",
    body.inviteCode || "-",
    body.ownAffiliateId || "-"
  ]);

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
