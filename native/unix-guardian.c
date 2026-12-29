// SPDX-License-Identifier: GPL-3.0-or-later
// Invoked through the platform's interactive authorization dialog. Never setuid.
// No shell or commands from profiles. Only the pinned core can be started.
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <errno.h>
#ifdef __APPLE__
#include <CommonCrypto/CommonDigest.h>
#define digest(data,n,out) CC_SHA256(data,(CC_LONG)(n),out)
#else
#include <openssl/sha.h>
#define digest(data,n,out) SHA256(data,n,out)
#endif

static volatile sig_atomic_t stopped;
static void stop(int sig) { (void)sig; stopped=1; }

// Verify an in-memory snapshot so changes to a file after authorization
// cannot change what runs. The private config is passed on stdin.
static int copy_verified(const char *path, const char *sha, size_t limit, int out) {
    int fd=open(path,O_RDONLY|O_NOFOLLOW|O_NONBLOCK);
    if(fd<0) return -1;
    struct stat st;
    if(fstat(fd,&st)||!S_ISREG(st.st_mode)||st.st_size<=0||(size_t)st.st_size>limit) {
        close(fd); return -1;
    }
    size_t n=(size_t)st.st_size, off=0;
    unsigned char *buf=malloc(n), hash[32];
    int result=-1;
    if(!buf) goto done;
    while(off<n) {
        ssize_t len=read(fd,buf+off,n-off);
        if(len<=0) goto done;
        off+=(size_t)len;
    }
    if(!digest(buf,n,hash)) goto done;
    char hex[65];
    for(int i=0;i<32;i++) snprintf(hex+2*i,3,"%02x",hash[i]);
    if(strcmp(hex,sha)) goto done;
    off=0;
    while(off<n) {
        ssize_t len=write(out,buf+off,n-off);
        if(len<=0) goto done;
        off+=(size_t)len;
    }
    result=0;
done:
    free(buf);
    close(fd);
    return result;
}

int main(int argc,char **argv) {
    if(argc!=5||argv[1][0]!='/'||argv[2][0]!='/'||strlen(argv[3])!=64) return 64;
    char *end=NULL;
    long id=strtol(argv[4],&end,10);
    if(*end||id<2||id>2147483647||kill((pid_t)id,0)) return 65;
    umask(077);
    char dir[]="/tmp/azadi-XXXXXXXX";
    if(!mkdtemp(dir)||chdir(dir)) return 66;
    int result=67;
    int config=open("session",O_RDWR|O_CREAT|O_EXCL,0600);
    if(config<0) goto cleanup;
    unlink("session");
    if(copy_verified(argv[2],argv[3],8u<<20,config)||lseek(config,0,SEEK_SET)<0) goto cleanup;
    int core=open("sing-box",O_WRONLY|O_CREAT|O_EXCL,0700);
    if(core<0) goto cleanup;
    int bad=copy_verified(argv[1],CORE_SHA256,256u<<20,core);
    if(close(core)||bad||access(argv[2],F_OK)||kill((pid_t)id,0)) goto cleanup;
    signal(SIGTERM,stop); signal(SIGINT,stop); signal(SIGHUP,stop);
    pid_t pid=fork();
    if(pid<0) goto cleanup;
    if(pid==0) {
        if(dup2(config,STDIN_FILENO)<0) _exit(70);
        if(config!=STDIN_FILENO) close(config);
        char *const args[]={"sing-box","run","-c","stdin",NULL};
        char *const env[]={"PATH=/usr/bin:/bin:/usr/sbin:/sbin","HOME=/","LANG=C",NULL};
        execve("./sing-box",args,env);
        _exit(71);
    }
    close(config);config=-1;
    int status=0,ticks=0;
    for(;;) {
        pid_t ended=waitpid(pid,&status,WNOHANG);
        if(ended==pid){result=WIFEXITED(status)?WEXITSTATUS(status):72;break;}
        if(ended<0&&errno!=EINTR) break;
        // The parent revokes the session by removing its unique file. Also
        // detect a crashed UI even when its authorization broker outlives it.
        if(stopped||ticks||kill((pid_t)id,0)||access(argv[2],F_OK)) {
            if(ticks==0) kill(pid,SIGINT);
            if(ticks==40) kill(pid,SIGKILL);
            ticks++;
        }
        usleep(100000);
    }
cleanup:
    if(config>=0)close(config);
    unlink("sing-box");
    if(!chdir("/"))rmdir(dir);
    return result;
}
