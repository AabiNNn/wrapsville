<?php
// GET api/status.php
// Dipakai order.html: cek awal + polling 30 detik.
// {status:"open"|"closed", sisa, batas, terpakai}
require __DIR__ . "/lib/bootstrap.php";

json_out(po_status());
