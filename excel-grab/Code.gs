var API_URL = "https://bimbo.gen-dev.tech/api";
var USERNAME = "sonya";
var PASSWORD = "REPLACE_ME";

var COLUMN_MAP = {
  "Проект": "project_name",
  "Тип образца": "biomaterial_type_name",
  "Номер пациента": "patient_number",
  "Номер визита": "visit_number",
  "lv-код криопробирки": "lvl",
  "№ аликвоты": "aliquot_number",
  "Позиция в штативе": "rack_position",
  "№ штатива": "stand_barcode",
  "Статус штатива": "stand_status_raw",
  "Ячейка": "cell",
  "Полка": "shelf",
  "Рэк": "rack",
  "Биобанк (хранилище)": "biobank_storage_name",
  "Температурный режим": "temperature",
  "Локация": "location_name",
  "Назначение": "purpose"
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Биобанк")
    .addItem("Синхронизировать с БД", "syncToDatabase")
    .addToUi();
}

function getToken() {
  Logger.log("Авторизация...");
  var response = UrlFetchApp.fetch(API_URL + "/auth/login", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ username: USERNAME, password: PASSWORD }),
    muteHttpExceptions: true
  });
  Logger.log("Auth status: " + response.getResponseCode());
  if (response.getResponseCode() !== 200) {
    throw new Error("Ошибка авторизации: " + response.getContentText());
  }
  return JSON.parse(response.getContentText()).token;
}

function apiGet(path, token) {
  var response = UrlFetchApp.fetch(API_URL + path, {
    method: "get",
    headers: { "Authorization": "Bearer " + token },
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) {
    throw new Error("GET " + path + " failed: " + response.getContentText());
  }
  return JSON.parse(response.getContentText());
}

function buildDictMap(rows, keyField) {
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var k = rows[i][keyField];
    if (k) map[String(k).trim().toLowerCase()] = rows[i].id;
  }
  return map;
}

function loadDictionaries(token) {
  Logger.log("Загрузка справочников...");
  var projects = apiGet("/projects", token);
  var biomats = apiGet("/biomaterial-types", token);
  var locations = apiGet("/locations", token);
  var statuses = apiGet("/statuses", token);
  var storages = apiGet("/biobank-storages", token);
  var stands = apiGet("/stands", token);

  return {
    projectMap: buildDictMap(projects, "campaign"),
    biomatMap: buildDictMap(biomats, "name"),
    locationMap: buildDictMap(locations, "name"),
    statusMap: buildDictMap(statuses, "name"),
    storageMap: buildDictMap(storages, "name"),
    standMap: buildDictMap(stands, "barcode")
  };
}

function getExistingSamples(token) {
  var allSamples = [];
  var offset = 0;
  var limit = 1000;
  while (true) {
    var data = apiGet("/samples?limit=" + limit + "&offset=" + offset, token);
    Logger.log("GET /samples offset=" + offset + " got " + data.data.length + " of " + data.total);
    allSamples = allSamples.concat(data.data);
    if (allSamples.length >= data.total || data.data.length === 0) break;
    offset += limit;
  }
  Logger.log("Всего в БД: " + allSamples.length);
  var map = {};
  for (var i = 0; i < allSamples.length; i++) {
    var s = allSamples[i];
    map[s.project_id + ":" + s.aliquot_number] = s;
  }
  return map;
}

function mapStandStatus(raw) {
  if (!raw) return null;
  var t = String(raw).trim().toLowerCase();
  if (t === "заполнен" || t === "full") return "full";
  if (t === "запечатан" || t === "sealed") return "sealed";
  return "filling";
}

function syncToDatabase() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) { Logger.log("Таблица пуста"); return; }

  var headers = data[0];
  var headerMap = {};
  var foundHeaders = [];
  var missedHeaders = [];
  for (var h = 0; h < headers.length; h++) {
    var header = String(headers[h]).trim();
    if (COLUMN_MAP[header]) {
      headerMap[COLUMN_MAP[header]] = h;
      foundHeaders.push(header);
    } else if (header) {
      missedHeaders.push(header);
    }
  }
  Logger.log("Распознано: " + foundHeaders.join(", "));
  Logger.log("Не распознано: " + missedHeaders.join(", "));
  Logger.log("Строк данных: " + (data.length - 1));

  if (headerMap["aliquot_number"] === undefined) {
    Logger.log("ОШИБКА: Не найдена колонка '№ аликвоты'");
    return;
  }

  var token = getToken();
  var dicts = loadDictionaries(token);
  var defaultStatusId = dicts.statusMap["stored"];
  if (!defaultStatusId) {
    Logger.log("ОШИБКА: справочник statuses не содержит запись 'stored'");
    return;
  }

  var existingSamples = getExistingSamples(token);

  var toCreate = [];
  var toUpdate = [];
  var skipped = 0;
  var skippedEmpty = 0;
  var skippedNoAliquot = 0;
  var skippedNoProject = 0;
  var skippedNoBiomat = 0;
  var unresolvedLocations = {};
  var unresolvedStorages = {};
  var unresolvedStands = {};

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var raw = {};
    for (var field in headerMap) {
      var val = row[headerMap[field]];
      if (val === "" || val === null || val === undefined) continue;
      raw[field] = field === "temperature" ? Number(val) : String(val).trim();
    }

    if (!raw["aliquot_number"]) {
      skipped++;
      var hasAnyData = false;
      for (var f in headerMap) {
        var v = row[headerMap[f]];
        if (v !== "" && v !== null && v !== undefined) { hasAnyData = true; break; }
      }
      if (hasAnyData) skippedNoAliquot++; else skippedEmpty++;
      continue;
    }

    var projectName = raw["project_name"];
    var project_id = projectName ? dicts.projectMap[String(projectName).toLowerCase()] : null;
    if (!project_id) {
      skipped++;
      skippedNoProject++;
      continue;
    }

    var biomatName = raw["biomaterial_type_name"];
    var biomaterial_type_id = biomatName ? dicts.biomatMap[String(biomatName).toLowerCase()] : null;
    if (!biomaterial_type_id) {
      skipped++;
      skippedNoBiomat++;
      continue;
    }

    var location_id = null;
    if (raw["location_name"]) {
      var locKey = String(raw["location_name"]).toLowerCase();
      location_id = dicts.locationMap[locKey] || null;
      if (!location_id) unresolvedLocations[raw["location_name"]] = (unresolvedLocations[raw["location_name"]] || 0) + 1;
    }

    var biobank_storage_id = null;
    if (raw["biobank_storage_name"]) {
      var stKey = String(raw["biobank_storage_name"]).toLowerCase();
      biobank_storage_id = dicts.storageMap[stKey] || null;
      if (!biobank_storage_id) unresolvedStorages[raw["biobank_storage_name"]] = (unresolvedStorages[raw["biobank_storage_name"]] || 0) + 1;
    }

    var stand_id = null;
    if (raw["stand_barcode"]) {
      var sbKey = String(raw["stand_barcode"]).toLowerCase();
      stand_id = dicts.standMap[sbKey] || null;
      if (!stand_id) unresolvedStands[raw["stand_barcode"]] = (unresolvedStands[raw["stand_barcode"]] || 0) + 1;
    }

    var sample = {
      project_id: project_id,
      biomaterial_type_id: biomaterial_type_id,
      status_id: defaultStatusId,
      aliquot_number: raw["aliquot_number"]
    };
    if (location_id) sample.location_id = location_id;
    if (biobank_storage_id) sample.biobank_storage_id = biobank_storage_id;
    if (stand_id) sample.stand_id = stand_id;
    if (raw["patient_number"]) sample.patient_number = raw["patient_number"];
    if (raw["visit_number"]) sample.visit_number = raw["visit_number"];
    if (raw["lvl"]) sample.lvl = raw["lvl"];
    if (raw["rack_position"]) sample.rack_position = raw["rack_position"];
    if (raw["cell"]) sample.cell = raw["cell"];
    if (raw["shelf"]) sample.shelf = raw["shelf"];
    if (raw["rack"]) sample.rack = raw["rack"];
    if (raw["temperature"] !== undefined && !isNaN(raw["temperature"])) sample.temperature = raw["temperature"];
    if (raw["purpose"]) sample.purpose = raw["purpose"];
    var mappedStandStatus = mapStandStatus(raw["stand_status_raw"]);
    if (mappedStandStatus) sample.stand_status = mappedStandStatus;

    var key = project_id + ":" + raw["aliquot_number"];
    var existing = existingSamples[key];
    if (existing) {
      toUpdate.push({ id: existing.id, data: sample });
    } else {
      toCreate.push(sample);
    }
  }

  Logger.log("К созданию: " + toCreate.length + ", к обновлению: " + toUpdate.length);
  Logger.log("Пропущено: " + skipped + " (пустые: " + skippedEmpty + ", без аликвоты: " + skippedNoAliquot + ", проект не найден: " + skippedNoProject + ", биоматериал не найден: " + skippedNoBiomat + ")");
  if (Object.keys(unresolvedLocations).length) Logger.log("Нераспознанные локации (записаны как NULL): " + JSON.stringify(unresolvedLocations));
  if (Object.keys(unresolvedStorages).length) Logger.log("Нераспознанные хранилища (записаны как NULL): " + JSON.stringify(unresolvedStorages));
  if (Object.keys(unresolvedStands).length) Logger.log("Нераспознанные штативы (записаны как NULL): " + JSON.stringify(unresolvedStands));

  var created = 0;
  for (var b = 0; b < toCreate.length; b += 100) {
    var batch = toCreate.slice(b, b + 100);
    var response = UrlFetchApp.fetch(API_URL + "/samples/bulk", {
      method: "post",
      contentType: "application/json",
      headers: { "Authorization": "Bearer " + token },
      payload: JSON.stringify({ samples: batch }),
      muteHttpExceptions: true
    });
    Logger.log("POST /samples/bulk status: " + response.getResponseCode());
    if (response.getResponseCode() === 201) {
      var result = JSON.parse(response.getContentText());
      created += result.created || batch.length;
    } else {
      Logger.log("Ошибка создания: " + response.getContentText());
      return;
    }
  }

  var updated = 0;
  var updateErrors = 0;
  for (var u = 0; u < toUpdate.length; u += 100) {
    var ubatch = toUpdate.slice(u, u + 100);
    var payload = ubatch.map(function(item) { return { id: item.id, data: item.data }; });
    var resp = UrlFetchApp.fetch(API_URL + "/samples/bulk", {
      method: "patch",
      contentType: "application/json",
      headers: { "Authorization": "Bearer " + token },
      payload: JSON.stringify({ samples: payload }),
      muteHttpExceptions: true
    });
    Logger.log("PATCH /samples/bulk status: " + resp.getResponseCode() + " batch " + Math.floor(u / 100 + 1));
    if (resp.getResponseCode() === 200) {
      var rr = JSON.parse(resp.getContentText());
      updated += rr.updated || ubatch.length;
    } else {
      updateErrors++;
      Logger.log("Ошибка обновления батча: " + resp.getContentText());
    }
  }

  Logger.log("ГОТОВО. Создано: " + created + ", обновлено: " + updated + ", ошибок: " + updateErrors + ", пропущено: " + skipped);
}
