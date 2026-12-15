function doGet(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("SECRET");
  if (expectedSecret && (!e.parameter || e.parameter.secret !== expectedSecret)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var clientSheet = ss.getSheets()[0];
  var affSheet = ss.getSheetByName("Affiliates") || ss.insertSheet("Affiliates");

  if (affSheet.getLastRow() === 0) {
    affSheet.appendRow(["Tarikh & Masa", "Affiliate ID", "Nama", "Email", "No Telefon", "Status"]);
  }

  return ContentService.createTextOutput(
    JSON.stringify({
      version: 4,
      supportsStatusUpdate: true,
      supportsAffiliates: true,
      supportsCommission: true,
      rows: clientSheet.getDataRange().getDisplayValues(),
      affiliateRows: affSheet.getDataRange().getDisplayValues()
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
  var clientSheet = ss.getSheets()[0];

  if (body.action === "updateStatus") {
    var rowNumber = Number(body.rowNumber);
    var status = String(body.status || "").trim();
    if (!rowNumber || rowNumber < 2 || !status) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid row or status" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (!clientSheet.getRange(1, 5).getValue()) {
      clientSheet.getRange(1, 5).setValue("Status");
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
    if (!clientSheet.getRange(1, 8).getValue()) {
      clientSheet.getRange(1, 8).setValue("Komisen");
    }
    clientSheet.getRange(commRow, 8).setValue(commStatus);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedCommission: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "addAffiliate") {
    var affSheet = ss.getSheetByName("Affiliates") || ss.insertSheet("Affiliates");
    if (affSheet.getLastRow() === 0) {
      affSheet.appendRow(["Tarikh & Masa", "Affiliate ID", "Nama", "Email", "No Telefon", "Status"]);
    }
    affSheet.appendRow([
      body.timestamp || "",
      body.affiliateId || "",
      body.name || "",
      body.email || "",
      body.phone || "",
      body.status || "Active"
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
    var affSheetUpd = ss.getSheetByName("Affiliates");
    var affRow = Number(body.rowNumber);
    var affStatus = String(body.status || "").trim();
    if (!affSheetUpd || !affRow || affRow < 2 || !affStatus) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid affiliate row" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    affSheetUpd.getRange(affRow, 6).setValue(affStatus);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedAffiliate: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (clientSheet.getLastRow() === 0) {
    clientSheet.appendRow([
      "Tarikh & Masa",
      "Nama",
      "Email",
      "No Telefon",
      "Status",
      "Affiliate ID",
      "Nama Affiliate",
      "Komisen"
    ]);
  } else {
    if (!clientSheet.getRange(1, 5).getValue()) clientSheet.getRange(1, 5).setValue("Status");
    if (!clientSheet.getRange(1, 6).getValue()) clientSheet.getRange(1, 6).setValue("Affiliate ID");
    if (!clientSheet.getRange(1, 7).getValue()) clientSheet.getRange(1, 7).setValue("Nama Affiliate");
    if (!clientSheet.getRange(1, 8).getValue()) clientSheet.getRange(1, 8).setValue("Komisen");
  }

  clientSheet.appendRow([
    body.timestamp || "",
    body.name || "",
    body.email || "",
    body.phone || "",
    body.status || "Pending",
    body.affiliateId || "DIRECT",
    body.affiliateName || "-",
    body.commissionStatus || "Unpaid"
  ]);

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
