// Test-only DNS receiver for the hostile-release fixture (REFINE-C1b.md item 10). Loaded into the browsers with
// LD_PRELOAD: logs every name looked up through getaddrinfo to $DNSLOG_FILE, answers *.leak.test and localhost with
// 127.0.0.1, and refuses every other name it sees. It cannot see lookups that bypass getaddrinfo.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <netdb.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static int ends(const char *s, const char *suf){size_t a=strlen(s),b=strlen(suf);return a>=b&&strcmp(s+a-b,suf)==0;}
int getaddrinfo(const char *node, const char *svc, const struct addrinfo *h, struct addrinfo **res){
  static int (*real)(const char*,const char*,const struct addrinfo*,struct addrinfo**);
  if(!real) real=dlsym(RTLD_NEXT,"getaddrinfo");
  if(node){ const char *f=getenv("DNSLOG_FILE"); if(f){FILE *o=fopen(f,"a"); if(o){fprintf(o,"%s\n",node);fclose(o);}}
    if(ends(node,".leak.test")||!strcmp(node,"localhost")) return real("127.0.0.1",svc,h,res);
    if(!strcmp(node,"127.0.0.1")||!strcmp(node,"::1")) return real(node,svc,h,res);
    return EAI_NONAME; }
  return real(node,svc,h,res);
}
