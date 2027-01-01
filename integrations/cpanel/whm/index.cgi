#!/usr/local/cpanel/3rdparty/bin/perl
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Golub Webmail: WHM > Plugins > Golub Webmail.
#
# cpsrvd runs this as root, only for WHM users with all privileges (AppConfig acls=all), and every
# URL carries the session's cpsess token, which also guards the forms against cross-site posts.
# It edits /etc/golub.env, the settings a Docker install keeps in compose and .env, checks them
# with `golub -check` before restarting Golub with them, and updates Golub from GitHub releases.
use strict;
use warnings;

BEGIN { unshift @INC, '/usr/local/cpanel'; }

my $prefix  = '/usr/local/golub';
my $golub   = "$prefix/golub";
my $bin     = "$prefix/cpanel/bin";
my $envfile = '/etc/golub.env';

my $root = eval {
    require Whostmgr::ACLS;
    Whostmgr::ACLS::init_acls();
    Whostmgr::ACLS::hasroot();
};
if ( !$root ) {
    print "Status: 403\r\nContent-type: text/plain; charset=utf-8\r\n\r\nGolub: root only.\n";
    exit;
}

# Settings shown on the page, in the order of the Configuration docs. Secrets are not shown.
my @groups = (
    [
        'Mail server',
        'Golub signs in to the mail server on this machine. Without TLS only for loopback and private addresses.',
        [
            [ 'GOLUB_IMAP_HOST', 'IMAP host', 'text',   '127.0.0.1' ],
            [ 'GOLUB_IMAP_TLS',  'IMAP TLS',  'select', 'starttls', [qw(none starttls implicit)] ],
            [ 'GOLUB_IMAP_PORT', 'IMAP port', 'text',   '', '993 with implicit TLS, otherwise 143' ],
            [ 'GOLUB_SMTP_HOST', 'SMTP host', 'text',   '', 'Same as the IMAP host when empty' ],
            [ 'GOLUB_SMTP_TLS',  'SMTP TLS',  'select', 'starttls', [qw(none starttls implicit)] ],
            [ 'GOLUB_SMTP_PORT', 'SMTP port', 'text',   '', '465 with implicit TLS, otherwise 587' ],
            [ 'GOLUB_TLS_CA',    'Extra CA bundle', 'text', '', 'For a mail server with a private certificate' ],
        ]
    ],
    [
        'Service',
        'Users reach Golub through cPanel webmail, on the webmail port, so it only listens on this machine.',
        [
            [ 'GOLUB_LISTEN', 'Internal address', 'text', '127.0.0.1:8095', 'A loopback address and a free port' ],
        ]
    ],
    [
        'Defaults',
        'Each user can change language and theme in Golub; sign-in and sign-out follow the cPanel session.',
        [
            [ 'GOLUB_DEFAULT_LOCALE', 'Language',       'select', 'en',     [qw(en sr-Latn ar sv)] ],
            [ 'GOLUB_DEFAULT_THEME',  'Theme',          'select', 'system', [qw(system light dark)] ],
            [ 'GOLUB_LOG_LEVEL',      'Log level',      'select', 'info',   [qw(debug info warn error)] ],
        ]
    ],
    [
        'Branding',
        'Put a logo in /etc/golub/: Golub cannot read files under /home.',
        [
            [ 'GOLUB_BRAND_NAME',   'Name',          'text', '', 'Golub when empty' ],
            [ 'GOLUB_BRAND_LOGO',   'Logo file',     'text', '', '.png, .jpg, .svg or .webp, up to 512 KB' ],
            [ 'GOLUB_BRAND_LOGO_DARK', 'Logo on dark', 'text', '', 'Optional, for the menu and the dark theme' ],
            [ 'GOLUB_BRAND_ICON',   'Tab icon',      'text', '', 'Optional, same formats and .ico' ],
            [ 'GOLUB_BRAND_ACCENT', 'Accent colour', 'text', '', 'Like #2563eb' ],
        ]
    ],
);

sub esc {
    my $s = shift // '';
    $s =~ s/&/&amp;/g;
    $s =~ s/</&lt;/g;
    $s =~ s/>/&gt;/g;
    $s =~ s/"/&quot;/g;
    $s =~ s/'/&#39;/g;
    return $s;
}

sub read_file {
    my $f = shift;
    open my $fh, '<', $f or return '';
    local $/;
    return scalar <$fh>;
}

sub read_env {
    my ( @lines, %v );
    for my $line ( split /\n/, read_file($envfile) ) {
        push @lines, $line;
        $v{$1} = $2 if $line =~ /^(GOLUB_[A-Z_]+)=(.*)$/;
    }
    return ( \@lines, \%v );
}

# Writes the settings, keeping secrets, comments and anything this page does not show.
sub env_text {
    my ( $lines, $new ) = @_;
    my %left = %$new;
    my @out;
    for my $line (@$lines) {
        if ( $line =~ /^(GOLUB_[A-Z_]+)=/ && exists $new->{$1} ) {
            my $k = $1;
            next unless exists $left{$k};
            my $val = delete $left{$k};
            push @out, "$k=$val" if $val ne '';
            next;
        }
        push @out, $line;
    }
    for my $k ( sort keys %left ) {
        push @out, "$k=$left{$k}" if $left{$k} ne '';
    }
    return join( "\n", @out ) . "\n";
}

sub write_file {
    my ( $f, $text, $mode ) = @_;
    open my $fh, '>', "$f.tmp" or die "$f.tmp: $!";
    chmod $mode, "$f.tmp";
    print {$fh} $text;
    close $fh or die "$f.tmp: $!";
    rename "$f.tmp", $f or die "$f: $!";
}

sub run {
    my @cmd = @_;
    my $pid = open my $fh, '-|';
    die "fork: $!" unless defined $pid;
    if ( !$pid ) {
        open STDERR, '>&', \*STDOUT;
        exec @cmd or exit 127;
    }
    local $/;
    my $out = <$fh> // '';
    close $fh;
    return ( $? >> 8, $out );
}

sub service_active {
    my ($code) = run( 'systemctl', 'is-active', '--quiet', 'golub.service' );
    return $code == 0;
}

sub newer {
    my ( $a, $b ) = @_;    # is $b newer than $a
    my @a = split /[.\-]/, $a;
    my @b = split /[.\-]/, $b;
    for my $i ( 0 .. 2 ) {
        my ( $x, $y ) = ( $a[$i] // 0, $b[$i] // 0 );
        return 0 if $x !~ /^\d+$/ || $y !~ /^\d+$/;
        return $y > $x if $x != $y;
    }
    return 0;
}

sub parse_form {
    my $body = '';
    if ( ( $ENV{'REQUEST_METHOD'} // '' ) eq 'POST' ) {
        my $len = $ENV{'CONTENT_LENGTH'} // 0;
        $len = 1_000_000 if $len > 1_000_000;
        read( STDIN, $body, $len );
    }
    my %f;
    for my $pair ( split /&/, $body ) {
        my ( $k, $v ) = split /=/, $pair, 2;
        next unless defined $k;
        for ( $k, $v ) {
            next unless defined;
            tr/+/ /;
            s/%([0-9A-Fa-f]{2})/chr hex $1/ge;
        }
        $f{$k} = $v // '';
    }
    return \%f;
}

# --- actions -----------------------------------------------------------------------------
my $form = parse_form();
my $action = $form->{'action'} // '';
my ( @notes, $output );

sub note { push @notes, [@_] }

if ( $action eq 'save' ) {
    my ( $lines, $old ) = read_env();
    my ( %new, @bad );
    for my $g (@groups) {
        for my $f ( @{ $g->[2] } ) {
            my $k = $f->[0];
            my $v = $form->{$k} // '';
            $v =~ s/^\s+|\s+$//g;
            push @bad, $f->[1] if $v =~ /[\x00-\x1f\x7f\\"']/;
            $new{$k} = $v;
        }
    }
    push @bad, 'Internal address (must be 127.0.0.1:port)' if $new{'GOLUB_LISTEN'} !~ /^(?:127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/;
    if (@bad) {
        note( 'danger', 'Not saved: check ' . join( ', ', @bad ) . '.' );
    }
    else {
        my $text = env_text( $lines, \%new );
        write_file( "$envfile.new", $text, 0600 );
        local $ENV{'GOLUB_ENV_FILE'} = "$envfile.new";
        my ( $code, $out ) = run( "$bin/golub-envrun", $golub, '-check' );
        if ( $code != 0 ) {
            unlink "$envfile.new";
            note( 'danger', 'Not saved: Golub refused these settings.' );
            $output = $out;
        }
        else {
            my $backup = read_file($envfile);
            rename "$envfile.new", $envfile or die "$envfile: $!";
            my ( $wcode, $wout ) = run("$bin/golub-webmail");
            run( 'systemctl', 'restart', 'golub.service' );
            sleep 2;
            if ( service_active() ) {
                note( 'success', 'Saved. Golub restarted with the new settings.' );
                note( 'warning', $wout ) if $wcode != 0 || $wout ne '';
            }
            else {
                my ( undef, $log ) = run( 'journalctl', '-u', 'golub.service', '-n', '15', '--no-pager', '-o', 'cat' );
                write_file( $envfile, $backup, 0600 );
                run( 'systemctl', 'restart', 'golub.service' );
                note( 'danger', 'Golub did not start with these settings, so the previous ones are back.' );
                $output = $log;
            }
        }
    }
}
elsif ( $action eq 'update' ) {
    my ( $code, $out ) = run( "$bin/golub-update" );
    $output = $out;
    note( $code == 0 ? 'success' : 'danger', $code == 0 ? 'Golub is updated.' : 'The update failed; Golub keeps running the version it had.' );
}
elsif ( $action eq 'restart' ) {
    run( 'systemctl', 'restart', 'golub.service' );
    sleep 1;
    note( service_active() ? 'success' : 'danger', service_active() ? 'Golub restarted.' : 'Golub did not start; see the log below.' );
}

# --- page --------------------------------------------------------------------------------
my ( undef, $env ) = read_env();
my ( undef, $installed ) = run( $golub, '-version' );
$installed =~ s/\s+//g;
my ( undef, $check ) = run( "$bin/golub-update", '--check' );
my ($latest) = $check =~ /^latest=(\S*)/m;
$latest //= '';
my $active = service_active();

print "Content-type: text/html; charset=utf-8\r\n\r\n";
my $chrome = eval { require Whostmgr::HTMLInterface; 1 };
if ($chrome) {
    Whostmgr::HTMLInterface::defheader( 'Golub Webmail', '', '/cgi/golub/index.cgi' );
}
else {
    print qq{<!doctype html>\n<html><head><meta charset="utf-8"><title>Golub Webmail</title></head><body>\n};
}

print <<'CSS';
<style>
  .golub { max-width: 980px; padding-top: 22px; }
  .golub .masthead { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; }
  .golub .masthead h1 { margin: 0; font-size: 24px; font-weight: 700; }
  .golub .masthead p { margin: 2px 0 0; color: #666; }
  .golub .masthead .links { margin-left: auto; display: flex; gap: 18px; font-size: 14px; }
  .golub .logo { flex: none; overflow: visible; }
  .golub .logo-head { transform-box: view-box; transform-origin: 38px 30px; transform: rotate(var(--tilt, 0deg)); transition: transform .2s ease-out; }
  .golub .logo-pupil { transform: translate(var(--px, 0px), var(--py, 0px)); transition: transform .12s ease-out; }
  @media (prefers-reduced-motion: reduce) { .golub .logo-head, .golub .logo-pupil { transition: none; } }
  .golub h2 { margin-top: 28px; font-size: 20px; }
  .golub .lead-in { color: #666; margin: -4px 0 12px; }
  .golub .grid { display: grid; grid-template-columns: 220px 1fr; gap: 10px 18px; align-items: center; }
  .golub .grid label { margin: 0; font-weight: 600; }
  .golub .grid .help { grid-column: 2; color: #777; font-size: 12px; margin-top: -6px; }
  .golub .status { display: flex; gap: 28px; flex-wrap: wrap; align-items: center; padding: 14px 18px; border: 1px solid #ddd; border-radius: 4px; background: #fafafa; }
  .golub .status b { display: block; font-size: 12px; color: #777; font-weight: 600; text-transform: uppercase; }
  .golub .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; }
  .golub pre { max-height: 320px; overflow: auto; font-size: 12px; background: #1d2b3a; color: #e8eef4; padding: 12px; border-radius: 4px; }
  .golub .actions { margin-top: 18px; display: flex; gap: 8px; flex-wrap: wrap; }
  .golub form.inline { display: inline; }
</style>
CSS

print qq{<div class="golub">\n};
print <<'HEAD';
<div class="masthead">
  <svg class="logo" viewBox="0 0 64 64" width="48" height="48" aria-hidden="true" data-logo>
    <rect width="64" height="64" rx="14" fill="#00ADD8" />
    <path d="M10 62c0-14 6-22 14-26-4-6-4-14 2-20 8-8 22-6 26 4 3 7 0 13-4 16 6 4 10 12 10 26Z" fill="#fff" opacity=".18" />
    <path d="M14 46c8 6 26 6 36-2" fill="none" stroke="#34D399" stroke-width="5" stroke-linecap="round" />
    <path d="M16 54c8 5 24 5 32-2" fill="none" stroke="#A78BFA" stroke-width="4.5" stroke-linecap="round" />
    <g class="logo-head">
      <circle cx="34" cy="26" r="9" fill="#fff" />
      <g class="logo-pupil">
        <circle cx="36" cy="26.5" r="5" fill="#0b1220" />
        <circle cx="38" cy="24.5" r="1.6" fill="#fff" />
      </g>
      <ellipse cx="47" cy="27" rx="3.4" ry="2.6" fill="#fff" />
      <path d="M49.5 29.5l9 3.5-9 2.5Z" fill="#334155" stroke="#334155" stroke-width="2.5" stroke-linejoin="round" />
    </g>
  </svg>
  <div><h1>Golub Webmail</h1><p>Fast, private and tracker-free webmail for cPanel</p></div>
  <div class="links">
    <a href="https://golubmail.com/docs/cPanel" target="_blank" rel="noopener">Docs</a>
    <a href="https://golubmail.com/" target="_blank" rel="noopener">Website</a>
  </div>
</div>
<script>
// the pigeon looks at the pointer, as on golubmail.com: the pupil moves toward it and the head tilts a little
(function () {
  var logo = document.querySelector('.golub [data-logo]');
  if (!logo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var head = logo.querySelector('.logo-head'), pupil = logo.querySelector('.logo-pupil'), frame = 0;
  addEventListener('pointermove', function (e) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(function () {
      var r = logo.getBoundingClientRect();
      var dx = e.clientX - (r.left + (34 / 64) * r.width), dy = e.clientY - (r.top + (26 / 64) * r.height);
      var dist = Math.hypot(dx, dy) || 1, reach = Math.min(1, dist / 160);
      pupil.style.setProperty('--px', ((dx / dist) * 3 * reach).toFixed(2) + 'px');
      pupil.style.setProperty('--py', ((dy / dist) * 3 * reach).toFixed(2) + 'px');
      var tilt = Math.max(-14, Math.min(14, (dy / dist) * 14 * reach * (dx < 0 ? -1 : 1)));
      head.style.setProperty('--tilt', tilt.toFixed(1) + 'deg');
    });
  });
  document.addEventListener('pointerleave', function () {
    pupil.style.setProperty('--px', '0px');
    pupil.style.setProperty('--py', '0px');
    head.style.setProperty('--tilt', '0deg');
  });
})();
</script>
HEAD
for my $n (@notes) {
    print qq{<div class="alert alert-$n->[0]">} . esc( $n->[1] ) . qq{</div>\n};
}
print '<pre>' . esc($output) . "</pre>\n" if defined $output && $output ne '';

my $color = $active ? '#2e9d4f' : '#c0392b';
my $state = $active ? 'Running' : 'Stopped';
my $upd   = $latest ne '' && newer( $installed, $latest );
print qq{<div class="status">\n};
print qq{<div><b>Service</b><span class="dot" style="background:$color"></span>$state</div>\n};
print qq{<div><b>Installed</b>} . esc($installed) . qq{</div>\n};
print qq{<div><b>Latest</b>} . ( $latest ne '' ? esc($latest) : 'unknown' ) . qq{</div>\n};
print qq{<div style="margin-left:auto">};
if ($upd) {
    print qq{<form class="inline" method="post" action="index.cgi"><input type="hidden" name="action" value="update"><button class="btn btn-primary" type="submit">Update to } . esc($latest) . qq{</button></form> };
}
elsif ( $latest ne '' ) {
    print qq{<span style="color:#2e9d4f">Up to date</span> };
}
print qq{<form class="inline" method="post" action="index.cgi"><input type="hidden" name="action" value="restart"><button class="btn btn-default" type="submit">Restart</button></form>};
print qq{</div></div>\n};

print qq{<form method="post" action="index.cgi">\n<input type="hidden" name="action" value="save">\n};
print qq{<p class="lead-in" style="margin-top:18px">Golub is in cPanel's webmail app list next to Roundcube and opens the same way, signed in with the cPanel session. Mail, settings and contacts stay in each mailbox.</p>\n};

for my $g (@groups) {
    my ( $title, $intro, $fields ) = @$g;
    print '<h2>' . esc($title) . "</h2>\n";
    print '<p class="lead-in">' . esc($intro) . "</p>\n" if $intro ne '';
    print qq{<div class="grid">\n};
    for my $f (@$fields) {
        my ( $k, $label, $type, $def, $extra ) = @$f;
        my $val = $env->{$k} // '';
        print qq{<label for="$k">} . esc($label) . qq{</label>};
        if ( $type eq 'select' ) {
            my $cur = $val ne '' ? $val : $def;
            print qq{<select class="form-control" id="$k" name="$k">};
            for my $o (@$extra) {
                print qq{<option value="} . esc($o) . '"' . ( $o eq $cur ? ' selected' : '' ) . '>' . esc($o) . '</option>';
            }
            print qq{</select>\n};
        }
        else {
            print qq{<input class="form-control" id="$k" name="$k" value="} . esc($val) . qq{" placeholder="} . esc($def) . qq{">\n};
            print '<div class="help">' . esc($extra) . "</div>\n" if defined $extra && $extra ne '';
        }
    }
    print qq{</div>\n};
}
print qq{<div class="actions"><button class="btn btn-primary" type="submit">Save and restart</button></div>\n</form>\n};


my ( undef, $log ) = run( 'journalctl', '-u', 'golub.service', '-n', '30', '--no-pager', '-o', 'short-iso' );
print qq{<h2>Log</h2><pre>} . esc($log) . qq{</pre>\n};
print qq{</div>\n};

if ($chrome) {
    Whostmgr::HTMLInterface::deffooter();
}
else {
    print "</body></html>\n";
}
