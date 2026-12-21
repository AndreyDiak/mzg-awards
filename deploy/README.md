# Деплой премии на сервер CRM

Workflow **Deploy awards** запускается вручную из Actions → Run workflow.
По умолчанию сайт и API доступны на `http://VPS_HOST:8081`.

Изоляция от CRM:
- код: `/opt/mzg-awards/releases/<commit>`, текущая версия: `/opt/mzg-awards/current`;
- Compose-проект: `mzg-awards-prod`, собственные сеть и volume PostgreSQL;
- база не публикует порт на сервере;
- публикация сайта: 8081; занятый чужим приложением порт останавливает деплой;
- скрипт не выполняет `docker compose down`, prune и не обращается к `/opt/crm`.

В репозитории mzg-awards создай Environment `production` и его secrets:

| Secret | Значение |
| --- | --- |
| VPS_HOST | Тот же адрес VPS, что у CRM, без http:// |
| VPS_USER | SSH-пользователь с правами Docker и записи в /opt/mzg-awards |
| VPS_SSH_KEY | Закрытый SSH-ключ доступа к этому серверу |
| VPS_KNOWN_HOSTS | Проверенная строка known_hosts для VPS (hostname и публичный ключ сервера) |

Значения secrets из репозитория CRM прочитать через GitHub невозможно: их нужно задать и здесь. Передавай ключи через GitHub Settings → Environments → production → Secrets.
На сервере нужны Docker Compose v2 с поддержкой `up --wait`, bash, tar, curl, openssl, ss и flock. Для доступа извне порт 8081 должен быть разрешён в firewall провайдера и сервера.

При первом запуске генерируются отдельные пароли и ключ в `/opt/mzg-awards/shared/secrets.env` с закрытыми правами. Последующие деплои сохраняют этот файл и данные БД. Логин организатора — root; его пароль находится в ROOT_PASSWORD этого файла. Локальная .env и база разработчика не отправляются.

Если меняешь порт при повторном деплое, обнови APP_ORIGIN в secrets.env на соответствующий внешний адрес. Для HTTPS через reverse proxy укажи домен в APP_ORIGIN и SECURE_COOKIES=true.

Перед первым запуском проверь выбранный commit: workflow выкладывает именно его, а не незакоммиченные локальные изменения.
