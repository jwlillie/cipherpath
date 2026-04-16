# ─────────────────────────────────────────────────────────────────────────────
#  CipherPath — Challenge Image
#  Base: official Kali Linux rolling release
#  Activity: Level 2 · Linux CLI Navigation
# ─────────────────────────────────────────────────────────────────────────────
FROM kalilinux/kali-rolling:latest

# Install tools available in a real security lab
# Layer split: core OS tools first (changes rarely), then security tools
RUN apt-get update -qq && \
    apt-get install -y --no-install-recommends \
        bash curl wget netcat-openbsd \
        nano vim less tree \
        net-tools iproute2 iputils-ping \
        file binutils \
        python3 python3-pip \
        grep gawk sed findutils \
        sudo procps lsof \
        nmap \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# ── Non-root student user ────────────────────────────────────────────────────
RUN useradd -m -s /bin/bash student && \
    echo "student:cipherpath" | chpasswd && \
    usermod -aG sudo student && \
    echo "student ALL=(ALL) NOPASSWD: /bin/cat /root/root-secret.txt" >> /etc/sudoers && \
    echo "Defaults !fqdn" >> /etc/sudoers

# ── Challenge filesystem ─────────────────────────────────────────────────────
WORKDIR /home/student

# Public area — visible immediately
COPY challenge/README.txt  /home/student/README.txt
COPY challenge/mission.txt /home/student/mission.txt

# Documents folder
RUN mkdir -p /home/student/documents && \
    printf "# Security Cheatsheet\n\nOSI Layers:\n  7 Application\n  6 Presentation\n  5 Session\n  4 Transport\n  3 Network\n  2 Data Link\n  1 Physical\n\nKey ports:\n  22  SSH\n  80  HTTP\n  443 HTTPS\n  445 SMB\n  3389 RDP\n" \
    > /home/student/documents/cheatsheet.txt && \
    printf "[ ] Complete CLI challenge\n[ ] Find both flags\n[x] Set up lab environment\n" \
    > /home/student/documents/todo.txt

# Downloads folder with decoy files
RUN mkdir -p /home/student/downloads && \
    printf "This is a placeholder archive. Nothing interesting here.\n" \
    > /home/student/downloads/tools.tar.gz && \
    printf "4d3d3d3: Initial commit\n8a1b2c4: Add login module\n9f3e1a2: Fix SQL query\n" \
    > /home/student/downloads/git.log

# Hidden directory — Flag 1 lives here
RUN mkdir -p /home/student/.secrets && \
    printf "CIPHERPATH{ls_-la_reveals_all_hidden_dirs}\n" \
    > /home/student/.secrets/flag1.txt && \
    printf "Good find! Now look deeper in the system.\nHint: check /var/log for unusual entries.\n" \
    > /home/student/.secrets/hint.txt

# Log file with Flag 2 buried inside
RUN mkdir -p /var/log && \
    printf "Apr 10 09:01:12 kali sshd[1234]: Server listening on 0.0.0.0 port 22.\n" >> /var/log/auth.log && \
    printf "Apr 10 09:04:45 kali sshd[1236]: Accepted publickey for student from 192.168.1.50\n" >> /var/log/auth.log && \
    printf "Apr 10 09:15:01 kali CRON[2001]: (root) CMD (cd / && run-parts /etc/cron.hourly)\n" >> /var/log/auth.log && \
    printf "Apr 10 09:31:07 kali kernel: CIPHERPATH{grep_finds_needles_in_haystacks_2024}\n" >> /var/log/auth.log && \
    printf "Apr 10 09:45:22 kali sudo[3002]: student : TTY=pts/0 ; USER=root ; COMMAND=/usr/bin/apt\n" >> /var/log/auth.log && \
    chmod 644 /var/log/auth.log

# SUID binary challenge — a deliberately misconfigured binary for flag 3
RUN printf '#!/bin/bash\necho "CIPHERPATH{suid_privesc_vectors_are_dangerous}"\n' \
    > /usr/local/bin/reveal-secret && \
    chown root:root /usr/local/bin/reveal-secret && \
    chmod 4755 /usr/local/bin/reveal-secret && \
    ls -la /usr/local/bin/reveal-secret

# Locked file — shows permission concepts
RUN printf "This file is only readable by root.\nCIPHERPATH{bonus_sudo_unlocks_root_files}\n" \
    > /root/root-secret.txt && \
    chmod 600 /root/root-secret.txt

# ── Shell environment ────────────────────────────────────────────────────────
COPY challenge/bashrc /home/student/.bashrc
COPY challenge/motd    /etc/motd

# Set correct ownership
RUN chown -R student:student /home/student && \
    chmod 700 /home/student/.secrets

USER student
WORKDIR /home/student

ENV PS1='\[\033[01;32m\]student@kali\[\033[00m\]:\[\033[01;34m\]\w\[\033[00m\]\$ '
ENV TERM=xterm-256color
ENV HOME=/home/student

CMD ["/bin/bash", "--rcfile", "/home/student/.bashrc", "-i"]
