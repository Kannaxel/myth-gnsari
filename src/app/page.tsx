import Header from '@/components/Header';
import Slideshow from '@/components/Slideshow';
import Gallery from '@/components/Gallery';
import MemberGrid from '@/components/MemberGrid';
import { agenda, members } from '@/lib/data';

export default function Home() {
  return (
    <>
      <Header />

      <main id="top">
        <div className="hero">
          <div className="wrap">
            <div className="hero-text">
              <h1>
                Muaythai<span>Gunungsari</span>
              </h1>
              <p>Ruang kumpul, wadah diskusi, dan tempat tumbuh kembang bersama.</p>
              <div className="cta">
                <a className="btn" href="#gabung">
                  Gabung
                </a>
                <a className="btn alt" href="#galeri">
                  Lihat Dokumentasi
                </a>
              </div>
            </div>
            <div className="logo">
              <img src="/LOGO/LOGO.PNG" alt="Logo Muaythai Gunungsari Utama" />
            </div>
          </div>
        </div>

        <div className="band">
          <div className="wrap">
            <span>Solidaritas</span>
            <span>Kreativitas</span>
            <span>Kebersamaan</span>
            <span>Diskusi</span>
          </div>
        </div>

        <section id="tentang" className="about wrap">
          <div>
            <h2>Tentang Komunitas</h2>
            <p>
              Muaythai Gunungsari adalah tempat untuk tumbuh berkembang bersama. Meskipun membawa nama unik, grup ini
              murni wadah sosial dan tempat bersosialisasi tanpa kaitan dengan kegiatan olahraga bela diri.
            </p>
            <p>
              Tujuan utama kami sederhana: mempererat tali silaturahmi, mengadakan kegiatan lingkungan, dan tumbuh
              kembang baik bersama.
            </p>
          </div>
          <div className="stats">
            <div className="stat">
              <strong>{members.length}</strong>
              <span>Anggota Aktif</span>
            </div>
            <div className="stat">
              <strong>7x</strong>
              <span>Kumpul Rutin Mingguan</span>
            </div>
            <div className="stat">
              <strong>100%</strong>
              <span>Seru</span>
            </div>
          </div>
        </section>

        <section id="kegiatan" className="wrap">
          <h2>Kegiatan Utama</h2>
          <div className="programs">
            <div className="card">
              <h3>Tumbuh Berkembang Bersama</h3>
              <p>
                Sesi kumpul santai di basecamp untuk saling tukar ide, ngopi bareng, dan merencanakan agenda tumbuh
                kembang bersama.
              </p>
            </div>
            <div className="card">
              <h3>Lomba</h3>
              <p>Muaythai mencari prestasi</p>
            </div>
            <div className="card">
              <h3>Event &amp; Rekreasi</h3>
              <p>
                Agenda refreshing bersama seperti piknik outdoor, mabar santai, hingga acara kebersamaan di akhir
                pekan.
              </p>
            </div>
          </div>
        </section>

        <section id="anggota" className="wrap">
          <h2>Muaythai Member</h2>
          <MemberGrid />
          <p className="note">*Member Ganteng &amp; Cantik.</p>
        </section>

        <section id="galeri" className="wrap">
          <h2>Momen Sorotan</h2>
          <Slideshow />
          <Gallery />
        </section>

        <section id="agenda" className="sched wrap">
          <div className="sched-inner">
            <h2>Jadwal Agenda</h2>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>Hari</th>
                    <th>Waktu</th>
                    <th>Agenda</th>
                    <th>Lokasi</th>
                  </tr>
                </thead>
                <tbody>
                  {agenda.map((a) => (
                    <tr key={a.day}>
                      <td>{a.day}</td>
                      <td>{a.time}</td>
                      <td>{a.title}</td>
                      <td>{a.place}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="gabung" className="join">
          <div className="wrap join-wrap">
            <h2>Ingin Gabung?</h2>
            <p>Pintu terbuka lebar untuk siapa saja yang ingin bersilaturahmi. Langsung Kunjungi Instagram Kami.</p>
            <a href="https://www.instagram.com/myth.gnsari/" target="_blank" rel="noopener" className="btn">
              @myth.gnsari
            </a>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <span>&copy; 2026 Muaythai Gunungsari. All rights reserved.</span>
          <span>Surabaya, Jawa Timur.</span>
        </div>
      </footer>
    </>
  );
}
