# Trade Risk Manager

Desktop-приложение на Electron для планирования риска по сделкам на MOEX. Проект находится в рабочем WIP-состоянии: расчётная логика, локальное хранение, выбор тикеров, журнал сделок и базовый интерфейс уже есть, но продуктовая полировка и часть функций ещё запланированы.

## Что умеет сейчас

- Настраивать депозит и риск на сделку в процентах.
- Рассчитывать размер позиции для акций в лонг и шорт.
- Рассчитывать размер позиции для фьючерсов MOEX с учётом `MINSTEP` и `STEPPRICE`.
- Загружать и кэшировать каталог тикеров через MOEX ISS, с fallback на `data/tickers.json`.
- Подтягивать текущую цену инструмента через MOEX ISS, если она доступна.
- Сохранять рассчитанные сделки как открытые позиции.
- Частично или полностью закрывать позиции и считать реализованный PnL.
- Вести локальный журнал сделок в JSON-хранилище Electron.

## Запуск

Нужен Node.js и npm.

```powershell
npm install
npm start
```

Проверка расчётной логики:

```powershell
npm test
```

## Структура проекта

```text
data/
  tickers.json              Локальный fallback-список тикеров
electron/
  main.js                   Главное Electron-приложение, MOEX ISS и IPC API
  preload.js                Безопасный bridge API для renderer
  store.js                  Локальное JSON-хранилище
renderer/
  index.html                Разметка интерфейса
  app.js                    Клиентская логика интерфейса
  styles.css                Стили
src/
  risk.js                   Расчёты риска, позиции и PnL
tests/
  risk.test.js              Простые unit-тесты расчётной логики
project_description/
  README.md                 Старое/черновое описание проекта
  ui_ux_plan.md             План следующего UI/UX-прохода
```

## Расчёты

Риск на сделку:

```text
risk_sum = deposit * risk_percent / 100
```

Для акций:

```text
stop_length = abs(entry_price - stop_price)
quantity = floor(risk_sum / stop_length)
risk_rub = quantity * stop_length
margin = quantity * entry_price
```

Для фьючерсов:

```text
steps_in_stop = stop_points / minstep
working_lot = risk_sum / steps_in_stop / stepprice
quantity = floor(working_lot)
risk_rub = steps_in_stop * stepprice * quantity
```

## Хранение данных

Сделки, настройки риска, недавние тикеры, каталог тикеров и кэш спецификаций фьючерсов сохраняются в Electron `userData` в файле `risk-manager-data.json`. Путь к файлу показывается в интерфейсе в журнале.

Этот файл является пользовательским локальным состоянием и не должен попадать в Git.

## Что исключено из Git

В `.gitignore` вынесены:

- `node_modules/`, потому что зависимости восстанавливаются через `npm install`;
- сборочные артефакты Electron/Node;
- логи, кэши и coverage;
- `.env` и локальные настройки;
- пользовательское хранилище Electron;
- служебные файлы ОС и редакторов.

## Ближайшие задачи

- Доработать плотный журнал сделок и фильтры.
- Улучшить модальное закрытие позиции и превью PnL.
- Добавить экспорт/импорт журнала.
- Расширить тесты на edge cases и IPC-сценарии.
- Подготовить packaging для установки приложения.
