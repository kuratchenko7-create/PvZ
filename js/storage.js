// Крок 1. Модель даних: один запис — це транзакція.
// {
//   id:       number — унікальний ідентифікатор (в IndexedDB генерується autoIncrement),
//   amount:   number — сума в гривнях, > 0,
//   type:     'витрата' | 'дохід',
//   category: string — назва категорії, наприклад «Харчування»,
//   date:     string — дата операції у форматі YYYY-MM-DD,
// }

const LS_KEY = 'expense-tracker:transactions';
const LS_MIGRATED_KEY = 'expense-tracker:migrated-to-idb';

// Крок 5. Схема IndexedDB.
const DB_NAME = 'expense-tracker';
const DB_VERSION = 1;
const STORE_NAME = 'transactions';

// ---------- localStorage ----------

// Крок 2. Збереження масиву в localStorage.
function saveToLocalStorage(items) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch (error) {
    // Переповнене сховище або заборонений доступ — не ламаємо застосунок.
    console.error('Не вдалося зберегти дані в localStorage:', error);
  }
}

// Повертає масив записів або null, якщо даних немає чи вони пошкоджені.
function loadFromLocalStorage() {
  let raw;
  try {
    raw = localStorage.getItem(LS_KEY);
  } catch (error) {
    // Якщо сховище сайту заблоковане, доступ до localStorage теж кидає SecurityError.
    console.error('localStorage недоступний:', error);
    return null;
  }

  if (raw === null) {
    return null;
  }

  try {
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items : null;
  } catch (error) {
    console.error('Дані в localStorage пошкоджені, їх буде проігноровано:', error);
    return null;
  }
}

// ---------- IndexedDB ----------

let dbPromise = null;

// Крок 6. Відкриття бази, обгорнуте в Promise.
function openDB() {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB не підтримується цим браузером'));
      return;
    }

    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      // Деякі режими приватного перегляду кидають виняток уже на open().
      reject(error);
      return;
    }

    // Викликається лише при першому створенні бази або підвищенні версії.
    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Відкриття бази заблоковано іншою вкладкою'));
  });

  // Якщо відкрити не вдалося, наступний виклик спробує ще раз.
  dbPromise.catch(() => {
    dbPromise = null;
  });

  return dbPromise;
}

// Допоміжна функція: перетворює IDBRequest на Promise і чекає завершення транзакції.
async function runRequest(mode, makeRequest) {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const request = makeRequest(tx.objectStore(STORE_NAME));
    let result;

    request.onsuccess = () => {
      result = request.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Крок 7. CRUD-функції.

// Додає новий запис. Якщо id немає, IndexedDB згенерує його сам (autoIncrement).
// Повертає ключ доданого запису.
function addItem(item) {
  return runRequest('readwrite', (store) => store.put(item));
}

// Оновлює наявний запис (put перезаписує запис із тим самим id).
function updateItem(item) {
  return runRequest('readwrite', (store) => store.put(item));
}

function getAllItems() {
  return runRequest('readonly', (store) => store.getAll());
}

function deleteItem(id) {
  return runRequest('readwrite', (store) => store.delete(id));
}

function countItems() {
  return runRequest('readonly', (store) => store.count());
}

// Крок 8. Одноразова міграція з localStorage в IndexedDB.
async function migrateFromLocalStorage() {
  if (localStorage.getItem(LS_MIGRATED_KEY) === 'true') {
    return 0;
  }

  const legacyItems = loadFromLocalStorage();

  // У localStorage нічого немає — переносити нічого, прапорець не ставимо,
  // щоб міграція спрацювала, коли дані там з'являться.
  if (!legacyItems || legacyItems.length === 0) {
    return 0;
  }

  const storedCount = await countItems();
  let migrated = 0;

  if (storedCount === 0) {
    for (const item of legacyItems) {
      // id зі старих даних зберігаємо, щоб записи не дублювались при повторній спробі.
      await addItem(item);
      migrated += 1;
    }
  }

  // Прапорець ставимо лише після успішного перенесення — інакше міграція повториться.
  localStorage.setItem(LS_MIGRATED_KEY, 'true');
  return migrated;
}
