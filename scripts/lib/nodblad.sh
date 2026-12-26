# shellcheck shell=bash
# gawd nödblad: the sheet to print and lock away. With it, and nothing else
# from the server, gawd can be brought back on a new one: the keys, how each
# storage is set up again, and the steps in order.
#
# Sourced by nav.sh. cmd_nodblad writes the sheet on stdout and the advice
# about printing on stderr.
#
# The sheet holds every secret there is, so it exists only on the screen and
# on the paper: nothing here writes a file, and nothing is put in a
# here-document or a here-string, which bash keeps in a temporary file. It is
# not shown in the web either: on the local network that is plain HTTP.
#
# Runs on a Mac and a Synology too: bash 3.2 with BSD or BusyBox tools
# (.claude/rules/system.md).
# shellcheck disable=SC2154 # nav.sh's variables

# The account and the directory that a new Linux installation gets
# (installera.sh). Not this server's own: one installed before 2026-12-24 has
# the account naverp, and the lines on the sheet are typed on the new server.
NEW_ACCOUNT=gawd
NEW_DIR=/home/gawd/Nav-ERP
# The key file that the sheet's line for an SFTP storage names.
NEW_KEY_FILE=/home/$NEW_ACCOUNT/.ssh/gawd-lagring
INSTALLERS=https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts
# A value longer than this is a sign-in token, which nobody types from paper.
SHEET_LONG=100
BLANK=______________________________
# The storages that have their lines on the sheet, between spaces.
SHEET_SHOWN=" "
SHEET_RCLONE=rclone
SHEET_STORAGES=""
# rclone's settings file, and 1 when it is locked with a password.
SHEET_FILE=""
SHEET_LOCKED=0

# A setting of the copy outside the server, as its file gives it.
sheet_setting() { # <file> <name>
  (
    set +eu
    # shellcheck source=/dev/null
    . "$1" > /dev/null 2>&1
    eval "printf '%s' \"\${$2:-}\""
  )
}

# rclone must not stop to ask for the password of its settings.
sheet_rclone() { "$SHEET_RCLONE" --ask-password=false "$@" < /dev/null; }

# The lines of one storage in rclone's settings file: after "[name]", up to
# the next storage. Read from the file as text, since `rclone config show`
# prints "*** ENCRYPTED ***" in place of a password, and the line on the sheet
# needs what the file holds — the value that --no-obscure takes as it is.
sheet_section() { # <name>
  SHEET_NAME="[$1]" awk '
    /^\[.*\][ \t\r]*$/ { sub(/[ \t\r]*$/, ""); inside = ($0 == ENVIRON["SHEET_NAME"]); next }
    inside { sub(/\r$/, ""); print }' "$SHEET_FILE" 2> /dev/null
}

# One storage as the line that makes it again: rclone's own settings, with
# every value as it is kept there (a password is already obscured, hence
# --no-obscure on the line). What cannot be typed from paper is said in words.
# Each setting as <key> <value>: with <key>=<value>, the rclone of Ubuntu 22.04
# (1.53) takes them two and two, makes a storage that does not work, and says
# that all went well. After `--`, since a value may begin with a hyphen.
# A storage built on another one brings that one along.
sheet_storage() { # <name>
  local name=$1 shown="" line key value type="" pairs="" first="" notes="" bases="" flags="--no-obscure" other single="'" quote="'\\''" IFS=$IFS
  case "$SHEET_SHOWN" in *" $name "*) return 0 ;; esac
  SHEET_SHOWN="$SHEET_SHOWN$name "
  printf '\n  Lagringen %s\n' "$name"
  printf '    Kontot hos lagringstjänsten står på: %s\n' "$BLANK"
  printf '    Inloggningen dit finns hos:          %s\n' "$BLANK"

  if [ "$SHEET_LOCKED" = 0 ]; then
    shown=$(sheet_section "$name") || shown=""
    type=$(printf '%s\n' "$shown" | sed -n 's/^type = //p' | sed -n 1p)
  fi
  # Not in the file either when the storage is set through the environment
  # (RCLONE_CONFIG_<NAME>_TYPE).
  if [ -z "$type" ]; then
    if [ "$SHEET_LOCKED" = 1 ]; then
      printf '    rclones inställningar är låsta med ett lösenord: %s\n' "$BLANK"
    else
      printf '    Inställningarna för lagringen gick inte att läsa på servern.\n'
    fi
    printf '    Skriv här hur lagringen är upplagd: typ, adress, användare och lösenord eller nyckel.\n'
    printf '    %s%s\n    %s%s\n' "$BLANK" "$BLANK" "$BLANK" "$BLANK"
    printf '    På en ny server läggs den upp med: sudo -u %s -H rclone config\n' "$NEW_ACCOUNT"
    printf '    Den ska heta %s där också.\n' "$name"
    return 0
  fi

  IFS='
'
  set -f
  for line in $shown; do
    case "$line" in *" = "*) ;; *) continue ;; esac
    key=${line%% = *}
    value=${line#* = }
    case "$key" in type | "" | *[!a-z0-9_]*) continue ;; esac
    # The quotes that rclone's file puts around a value with both a backtick
    # and a quote in it are not a part of the value.
    case "$value" in \"\"\"*\"\"\") value=${value#\"\"\"} value=${value%\"\"\"} ;; esac
    [ -n "$value" ] || continue
    for other in $SHEET_STORAGES; do
      [ "$other" != "$name" ] || continue
      case " $value" in *" $other:"* | *"=$other:"*) bases="$bases$other
" ;; esac
    done
    case "$key" in
      key_file)
        pairs="$pairs key_file '$NEW_KEY_FILE'"
        first="    Nyckelfilen ($value) finns bara på servern. Skapa först en ny nyckel:
      sudo -u $NEW_ACCOUNT -H ssh-keygen -t ed25519 -N '' -f $NEW_KEY_FILE
    och lägg in den hos lagringstjänsten. Det som ska läggas in visas med:
      sudo cat $NEW_KEY_FILE.pub
"
        continue
        ;;
      # The password of the file that stays behind.
      key_file_pass) continue ;;
      *_file)
        notes="$notes    $key: filen $value finns bara på servern. Skaffa en ny hos lagringstjänsten,
      lägg den på den nya servern och lägg till $key '<filens plats>' sist i raden ovan.
"
        continue
        ;;
    esac
    if [ "${#value}" -gt "$SHEET_LONG" ]; then
      if [ "$key" = token ]; then
        # Without its token rclone would wait for a web browser on the
        # server, for ever. With this it saves the storage and ends.
        flags="--no-obscure --non-interactive"
        notes="$notes    Inloggningen står inte här. Raden ovan svarar med en text inom { }, som inte
    betyder något här. Logga sedan in på nytt med:
      sudo -u $NEW_ACCOUNT -H rclone config reconnect $name:
    Svara n på frågan om webbläsare. Då visas en rad som börjar med rclone authorize.
    Kör den på en dator som har webbläsare och rclone, och klistra in svaret på servern.
"
      else
        notes="$notes    $key är för långt för bladet och finns bara på servern. Skaffa ett nytt hos
      lagringstjänsten och lägg till $key '<värdet>' sist i raden ovan.
"
      fi
      continue
    fi
    pairs="$pairs $key '${value//$single/$quote}'"
  done
  set +f

  printf '%s' "$first"
  printf '    Läggs upp på en ny server med den här raden. Skriv allt på en rad:\n'
  case "$name" in
    *[!A-Za-z0-9_-]*) printf "      sudo -u %s -H rclone config create %s -- '%s' %s%s\n" "$NEW_ACCOUNT" "$flags" "${name//$single/$quote}" "$type" "$pairs" ;;
    *) printf '      sudo -u %s -H rclone config create %s -- %s %s%s\n' "$NEW_ACCOUNT" "$flags" "$name" "$type" "$pairs" ;;
  esac
  printf '%s' "$notes"
  for other in $bases; do
    case "$SHEET_SHOWN" in *" $other "*) continue ;; esac
    printf '    %s bygger på lagringen %s, som också ska läggas upp:\n' "$name" "$other"
    sheet_storage "$other"
  done
}

# The part about the copies outside the server, from the account's settings.
sheet_outside() { # <settings file>
  local remotes phrase_file phrase="" remote name
  remotes=$(sheet_setting "$1" REMOTES)
  phrase_file=$(sheet_setting "$1" PASSPHRASE_FILE)
  SHEET_RCLONE=$(sheet_setting "$1" RCLONE)
  SHEET_RCLONE=${SHEET_RCLONE:-rclone}
  # The last line of what rclone says is the file's place, also when the file
  # is locked — which `listremotes` and `config show` then fail on.
  SHEET_FILE=$(sheet_rclone config file 2> /dev/null | sed -n '$p') || SHEET_FILE=""
  SHEET_LOCKED=0 SHEET_STORAGES=""
  if grep '^RCLONE_ENCRYPT_V' "$SHEET_FILE" > /dev/null 2>&1; then
    SHEET_LOCKED=1
  else
    SHEET_STORAGES=$(sed -n 's/^\[\(.*\)\][[:space:]]*$/\1/p' "$SHEET_FILE" 2> /dev/null) || SHEET_STORAGES=""
  fi

  printf '\nSÄKERHETSKOPIORNA UTANFÖR SERVERN\n'
  printf '  En kopia varje natt, krypterad med lösenfrasen här under. De ligger på:\n'
  set -f
  for remote in $remotes; do
    case "$remote" in
      /*) printf '    %s\n' "$remote" ;;
      *:*) printf '    lagringen %s, mappen %s\n' "${remote%%:*}" "${remote#*:}" ;;
      *) printf '    %s\n' "$remote" ;;
    esac
  done
  set +f
  printf '\n  Lösenfrasen:\n'
  if [ -r "$phrase_file" ]; then phrase=$(cat "$phrase_file"); fi
  if [ -n "$phrase" ]; then
    printf '    %s\n' "$phrase"
  else
    printf '    %s\n    (Filen %s går inte att läsa. Skriv lösenfrasen här.)\n' "$BLANK" "$phrase_file"
  fi
  set -f
  for remote in $remotes; do
    # A folder on a disk of the server's own has no settings in rclone.
    case "$remote" in /*) continue ;; *:*) ;; *) continue ;; esac
    set +f
    name=${remote%%:*}
    sheet_storage "$name"
    set -f
  done
  set +f
  sheet_locked "$1" "$remotes"
}

# The storages where the server cannot delete the copies: whoever took the
# server may have hidden them or written over them, and the ones from before
# are still there. What is done differently then in the steps further down: the
# key first, for the one in the line above is the intruder's too. The command
# with the login that can lift the lock removes exactly the hidden ones.
sheet_locked() { # <settings file> <the storages of REMOTES>
  local locked remote shown=""
  locked=$(sheet_setting "$1" LOCKED_REMOTES)
  set -f
  for remote in $locked; do
    case " $2 " in *" $remote "*) shown="$shown $remote" ;; esac
  done
  if [ -n "$shown" ]; then
    printf '\n  Raderingslås\n'
    printf '    Servern kan inte radera kopiorna för gott på:%s\n' "$shown"
    for remote in $shown; do
      printf '    Inloggningen som kan häva låset på %s finns: %s\n' "$remote" "$BLANK"
    done
    printf '    Har någon brutit sig in på servern:\n'
    printf '     - Logga först in hos lagringstjänsten från en annan dator. Ta bort serverns\n'
    printf '       nyckel och skapa en ny med samma rättigheter. Skriv den nya nyckeln i raden\n'
    printf '       här ovan, i stället för den gamla.\n'
    printf '     - Följ sedan stegen här under, men skriv en dag före intrånget i steg 6 och 7:\n'
    printf '         sudo gawd extern lista ÅÅÅÅ-MM-DD\n'
    printf '         sudo gawd extern hämta <raden> ÅÅÅÅ-MM-DD\n'
    printf '     - När gawd är igång igen: gör resten av stegen under Efter ett intrång i manualen.\n'
    printf '     - Kör aldrig rclone purge eller rclone backend cleanup-hidden med inloggningen\n'
    printf '       som kan häva låset. De raderar just de gömda, hela kopiorna.\n'
  fi
  set +f
}

# The first steps on the new machine, the same with and without copies outside
# the server: gawd, and the key that opens what the database holds.
sheet_first_steps() {
  local gawd="sudo gawd" dir=$NEW_DIR
  if [ "$IS_MAC" = 1 ]; then
    gawd=gawd dir=$NAV_DIR
    printf ' 1. Installera gawd, i Terminal:\n'
    printf '      curl -fsSL %s/installera-mac.sh | bash\n' "$INSTALLERS"
  elif [ "$IS_SYNOLOGY" = 1 ]; then
    dir=$NAV_DIR
    printf ' 1. Installera gawd, inloggad på NAS:en med SSH:\n'
    printf '      curl -fsSL %s/installera-synology.sh | sudo bash\n' "$INSTALLERS"
  else
    printf ' 1. Installera gawd. Svarar servern att sudo inte finns: logga in som root,\n'
    printf '    skriv apt install sudo och börja sedan om härifrån.\n'
    printf '      sudo apt update\n      sudo apt install curl\n'
    printf '      curl -fsSL %s/installera.sh | sudo bash\n' "$INSTALLERS"
  fi
  printf '    Skapa ingen användare i gawd efteråt: användarna följer med kopian.\n'
  printf ' 2. Lägg in krypteringsnyckeln från det här bladet.\n'
  if [ "$IS_SYNOLOGY" = 1 ]; then
    # DSM has no editor but vi.
    printf "    Skriv raden så här, med nyckeln i stället för NYCKELN:\n      sudo sed -i 's/^SECRETS_KEY=.*/SECRETS_KEY=NYCKELN/' %s/.env\n" "$dir"
  else
    if [ "$IS_MAC" = 1 ]; then printf '    Öppna filen:\n      nano %s/.env\n' "$dir"; else printf '    Öppna filen:\n      sudo nano %s/.env\n' "$dir"; fi
    printf '    Byt raden som börjar med SECRETS_KEY= mot raden under KRYPTERINGSNYCKELN här ovan.\n'
    printf '    Spara med Ctrl+O och Enter, och stäng med Ctrl+X.\n'
  fi
  printf '    Starta sedan gawd med den nya nyckeln:\n      %s starta\n' "$gawd"
}

sheet_steps_outside() { # <1 when the storages have their lines above> <how many storages the copies go to>
  printf '\nSÅ FÅR DU TILLBAKA GAWD PÅ EN NY SERVER (Ubuntu eller Debian)\n'
  printf 'Skriv raderna som de står, en i taget och i den här ordningen.\n\n'
  sheet_first_steps
  printf ' 3. Installera programmen för kopiorna:\n      sudo apt install gnupg rclone\n'
  if [ "$1" = 1 ]; then
    printf ' 4. Lägg upp varje lagring här ovan, med raden som står under dess namn.\n'
  else
    printf ' 4. Lägg upp lagringen med samma namn som förut:\n      sudo -u %s -H rclone config\n' "$NEW_ACCOUNT"
  fi
  printf ' 5. Koppla gawd till lagringen:\n      sudo gawd extern sätt-upp\n'
  if [ "${2:-1}" -gt 1 ]; then
    # The question about a storage comes again after each one: Enter at the
    # second would leave the others without copies, and without a warning.
    printf '    Svara med varje lagring och mapp som står under "De ligger på" här ovan, en\n'
    printf '    i taget, och tryck Enter när alla är inlagda. Skriv lösenfrasen från det\n'
  else
    printf '    Svara med lagringen och mappen som står under "De ligger på" här ovan, och\n'
    printf '    tryck Enter när frågan om lagring kommer igen. Skriv lösenfrasen från det\n'
  fi
  printf '    här bladet när den efterfrågas. Svara ja på frågan om gawd på den här\n'
  printf '    servern ska ersättas med en kopia.\n'
  printf ' 6. Visa kopiorna:\n      sudo gawd extern lista\n'
  printf '    Den sista raden under daglig är den nyaste. Datumet står i namnet.\n'
  printf ' 7. Hämta den. Skriv hela raden du valde efter hämta:\n      sudo gawd extern hämta <raden>\n'
  printf ' 8. Läs in den. Raden att skriva står sist i det som steg 7 visade:\n      sudo gawd återställ "<fil>"\n'
  printf ' 9. Sätt upp den nattliga kopian från den nya servern, med Enter på varje fråga:\n      sudo gawd extern sätt-upp\n'
  printf '\ngawd öppnas sedan på den nya serverns adress, med samma inloggningar som förut.\n'
}

sheet_steps_local() {
  local gawd="sudo gawd" what="SERVER (Ubuntu eller Debian)"
  if [ "$IS_MAC" = 1 ]; then gawd=gawd what=MAC; fi
  if [ "$IS_SYNOLOGY" = 1 ]; then what=SYNOLOGY; fi
  printf '\nSÅ FÅR DU TILLBAKA GAWD PÅ EN NY %s\n' "$what"
  printf 'Skriv raderna som de står, en i taget och i den här ordningen.\n\n'
  sheet_first_steps
  printf ' 3. Lägg den nyaste säkerhetskopian på den nya datorn. Filen heter som\n'
  printf '    erp-2026-12-26_0230.sql.gz, med dagen och klockslaget den togs.\n'
  printf ' 4. Läs in den, med filens hela plats inom citattecken:\n      %s återställ "<fil>"\n' "$gawd"
  printf '\ngawd öppnas sedan på den nya datorns adress, med samma inloggningar som förut.\n'
}

sheet_advice() {
  {
    printf '\nSå skriver du ut bladet:\n'
    printf ' 1. Markera allt mellan de två raderna med likhetstecken och kopiera det.\n'
    printf ' 2. Klistra in det i Anteckningar (inte Word) och skriv ut.\n'
    printf ' 3. Stäng Anteckningar utan att spara.\n'
    printf ' 4. Rensa urklippshistoriken: Windows-tangenten + V, sedan Rensa alla.\n'
    printf ' 5. Förvara bladet inlåst, utanför lokalen där servern står.\n'
    printf 'Skriv ut ett nytt blad när du har bytt lagring, eller lösenord eller nyckel till\nden, och förstör det gamla.\n'
  } >&2
}

cmd_nodblad() {
  local config key lines="" outside=0 whose="" count=0 remote _
  # /dev/stdout is whatever descriptor 1 is.
  if [ -f /dev/stdout ]; then
    die "Nödbladet skrivs inte till en fil: där blir nycklarna liggande. Kör $NAV_CMD nödblad utan > och skriv ut det som visas."
  fi
  config=${NAV_ERP_BACKUP_CONFIG:-$HOME/.config/nav-erp-backup/config}
  if [ "$IS_MAC" = 0 ] && [ "$IS_SYNOLOGY" = 0 ]; then
    # Without settings of this account's: whose the copy is (lib/extern.sh).
    if [ -r "$config" ]; then
      outside=1
    elif [ "$(extern_whose)" = found ]; then
      whose=found
    else
      lines=$(offsite_lines)
      if printf '%s\n' "$lines" | extern_lines_from_script; then whose=$(extern_whose); fi
    fi
  fi
  key=$(env_value SECRETS_KEY 2> /dev/null || true)

  printf '==================== gawd: nödblad ====================\n'
  printf 'Utskrivet %s. Med det här bladet går gawd att få tillbaka på en ny\n' "$(clock %Y-%m-%d)"
  printf 'server. Den som har bladet kommer åt allt: förvara det inlåst.\n'
  printf '\nINSTALLATIONEN\n'
  printf '  Adress:   %s\n' "$(env_value WEB_ORIGIN 2> /dev/null || true)"
  printf '  Version:  %s\n' "$(current_version)"
  printf '  Katalog:  %s\n' "$NAV_DIR"
  printf '  Konto:    %s\n' "$NAV_USER"
  printf '\nKRYPTERINGSNYCKELN\n'
  printf '  Den låser upp lösenord och nycklar som är sparade i gawd. Raden i filen .env:\n'
  if [ -n "$key" ]; then
    printf '    SECRETS_KEY=%s\n' "$key"
  else
    printf '    SECRETS_KEY=%s\n    (Saknas i %s/.env. Skriv den här om den finns någon annanstans.)\n' "$BLANK" "$NAV_DIR"
  fi

  if [ "$outside" = 1 ]; then
    sheet_outside "$config"
    set -f
    for remote in $(sheet_setting "$config" REMOTES); do count=$((count + 1)); done
    set +f
    sheet_steps_outside 1 "$count"
  elif [ "$whose" = found ] || [ "$whose" = unknown ]; then
    printf '\nSÄKERHETSKOPIORNA UTANFÖR SERVERN\n  '
    if [ "$whose" = found ]; then extern_other_account; else extern_either; fi
    printf '  Lösenfrasen:                          %s\n' "$BLANK"
    printf '  Lagringens namn och mapp:             %s\n' "$BLANK"
    printf '  (raden REMOTES i det kontots ~/.config/nav-erp-backup/config)\n'
    printf '  Kontot hos lagringstjänsten står på:  %s\n' "$BLANK"
    printf '  Inloggningen dit finns hos:           %s\n' "$BLANK"
    printf '  Hur lagringen är upplagd:             %s\n' "$BLANK"
    printf '  (står i filen som det kontot får fram med: rclone config file)\n'
    sheet_steps_outside 0
  else
    printf '\nSÄKERHETSKOPIORNA\n'
    printf '  En kopia varje natt, i mappen %s\n' "$BACKUP_DIR"
    if [ "$IS_MAC" = 1 ]; then
      printf '  på den här datorn. gawd sköter ingen kopia utanför den: se till att mappen\n  följer med i Time Machine, till en disk som förvaras på en annan plats.\n'
    elif [ "$IS_SYNOLOGY" = 1 ]; then
      printf '  på den här NAS:en. gawd sköter ingen kopia utanför den: låt Hyper Backup\n  kopiera mappen till en annan plats.\n'
    elif [ "$whose" = none ]; then
      # gawd is told about copies, and no account here takes any: what is on
      # the storage is the old server's.
      printf '  på servern.\n  '
      extern_not_here
      printf '  Skriv sedan ut ett nytt blad.\n'
    else
      printf '  på servern, och ingen annanstans. Brinner servern eller blir den stulen är\n  de borta. Sätt upp en kopia utanför servern med: %s extern sätt-upp\n' "$NAV_CMD"
    fi
    if [ "$IS_MAC" = 1 ] || [ "$IS_SYNOLOGY" = 1 ]; then printf '  Kopian utanför förvaras hos: %s\n' "$BLANK"; fi
    sheet_steps_local
  fi
  printf '==================== slut på nödbladet ====================\n'

  sheet_advice
  if [ -t 1 ]; then
    printf '\nTryck Enter när bladet är utskrivet, så töms skärmen: ' >&2
    IFS= read -r _ < "$NAV_TTY" || true
    # The screen and what has scrolled off it.
    printf '\033[3J\033[H\033[2J'
  fi
}
